import "server-only"

import { ObjectId } from "mongodb"
import { agentRunsCol, autonomousAgentsCol } from "@/lib/db/collections"
import { store, cryptoId } from "@/lib/store/store"
import { AppError } from "@/lib/errors"
import { logger } from "@/lib/logging/logger"
import { authorizeAgent, entitlementDenial } from "@/lib/billing/entitlements/require"
import { consumeCredits, getAvailableCredits, grantCredits } from "@/lib/billing/credit-service"
import { getAgentCosts } from "@/lib/billing/runtime-config"
import type {
  AgentRunDoc,
  AutonomousAgentDoc,
  AutonomousAgentKind,
  AutonomousAgentSchedule,
  AutonomousAgentStatus,
} from "@/lib/types/autonomous-agents"
import {
  AGENT_DEFAULT_OBJECTIVES,
  defaultAgentName,
  isAgentKind,
  isAgentSchedule,
  isAgentStatus,
  nextRunAtFor,
  normalizeIntervalHours,
  isRecurring,
} from "./labels"
import { runAutonomousAgentTurn } from "./execute"
import { sendScheduledAgentReportEmail } from "./notifications"
import type { AgentDetailData, AgentReportsData, AgentsPageData, AgentView } from "./views"
import { toAgentView, toRunView } from "./views"

const RUN_LEASE_MS = 300_000
const MAX_RUN_ATTEMPTS = 2

/** Operator kill switch. On by default so the product is usable; set
 * `AUTONOMOUS_AGENTS_ENABLED=false` to stop every create, run and sweep. */
export function isAutonomousAgentsEnabled(): boolean {
  return process.env.AUTONOMOUS_AGENTS_ENABLED !== "false"
}

/** The refusal a route turns into the credits-shortfall dialog. */
export class AgentCreditError extends Error {
  required: number
  available: number
  constructor(required: number, available: number) {
    super(
      `You need ${required.toLocaleString()} credits for this agent run and have ${available.toLocaleString()} available.`,
    )
    this.name = "AgentCreditError"
    this.required = required
    this.available = available
  }
}

function assertEnabled(): void {
  if (!isAutonomousAgentsEnabled()) {
    throw new AppError("NOT_FOUND", "Autonomous agents are switched off.", 404)
  }
}

function cleanText(value: unknown, max: number): string {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : ""
}

function targetName(project: { name?: string; startingPoint?: string; businessId?: string }): string {
  return cleanText(project.name, 120) || "this business"
}

function connectedProject(project: { startingPoint?: string; businessId?: string }): boolean {
  return Boolean(project.businessId) || project.startingPoint === "existing_business"
}

async function ownedProject(userId: string, projectId: string) {
  const project = await store.getProject(projectId)
  if (!project || project.userId !== userId) {
    throw new AppError("UNAUTHORIZED_PROJECT_ACCESS")
  }
  return project
}

async function projectName(projectId: string): Promise<string> {
  const project = await store.getProject(projectId)
  return targetName(project ?? {})
}

async function checkPlan(userId: string, kind: AutonomousAgentKind): Promise<void> {
  const denial = entitlementDenial(await authorizeAgent(userId, kind))
  if (denial) throw new AppError("PLAN_LIMIT", denial.message, 402)
}

/** Validate and persist a new agent. The first recurring run is due immediately. */
export async function createAgent(input: {
  userId: string
  projectId: string
  kind: AutonomousAgentKind
  schedule?: AutonomousAgentSchedule
  intervalHours?: number
  notifyByEmail?: boolean
  name?: string
  objective?: string
}): Promise<AgentView> {
  assertEnabled()
  if (!isAgentKind(input.kind)) throw new AppError("VALIDATION", "Choose a valid agent type.")
  const schedule = input.schedule ?? "manual"
  if (!isAgentSchedule(schedule)) throw new AppError("VALIDATION", "Choose a valid schedule.")
  let intervalHours: number | undefined
  if (schedule === "custom") {
    const normalized = normalizeIntervalHours(input.intervalHours)
    if (normalized === null) {
      throw new AppError("VALIDATION", "Choose how many hours between runs (1 to 168).")
    }
    intervalHours = normalized
  }

  const project = await ownedProject(input.userId, input.projectId)
  await checkPlan(input.userId, input.kind)

  const now = Date.now()
  const id = `agent_${cryptoId()}`
  const name = cleanText(input.name, 120) || defaultAgentName(input.kind, targetName(project))
  const objective = cleanText(input.objective, 2_000) || AGENT_DEFAULT_OBJECTIVES[input.kind]
  const doc: AutonomousAgentDoc = {
    _id: new ObjectId(),
    id,
    userId: input.userId,
    projectId: input.projectId,
    ...(project.businessId ? { businessId: project.businessId } : {}),
    kind: input.kind,
    name,
    objective,
    schedule,
    ...(intervalHours !== undefined ? { intervalHours } : {}),
    notifyByEmail: input.notifyByEmail ?? true,
    status: "active",
    nextRunAt: schedule === "manual" ? null : now,
    lastRunAt: null,
    lastError: null,
    createdAt: now,
    updatedAt: now,
  }
  await (await autonomousAgentsCol()).insertOne(doc)
  logger.info("agents", "agent created", {
    userId: input.userId,
    agentId: id,
    kind: input.kind,
    schedule,
    intervalHours,
  })
  return toAgentView(doc, targetName(project), null)
}

export async function listAgentViews(userId: string): Promise<AgentView[]> {
  const col = await autonomousAgentsCol()
  const agents = (await col.find({ userId }).sort({ updatedAt: -1 }).limit(50).toArray()) as unknown as AutonomousAgentDoc[]
  if (agents.length === 0) return []

  const runsCol = await agentRunsCol()
  const latestRows = await runsCol
    .aggregate<{ _id: string; run: AgentRunDoc }>([
      { $match: { agentId: { $in: agents.map((agent) => agent.id) } } },
      { $sort: { createdAt: -1 } },
      { $group: { _id: "$agentId", run: { $first: "$$ROOT" } } },
    ])
    .toArray()
  const latest = new Map<string, AgentRunDoc>(latestRows.map((row) => [row._id, row.run]))

  const projects = await store.listProjects(userId)
  const names = new Map(projects.map((project) => [project.id, targetName(project)]))
  return agents.map((agent) => toAgentView(agent, names.get(agent.projectId) ?? "this business", latest.get(agent.id) ?? null))
}

export async function listAgentProjects(userId: string) {
  const projects = await store.listProjects(userId)
  return projects.map((project) => ({
    id: project.id,
    name: targetName(project),
    state: project.state,
    connectedBusiness: connectedProject(project),
  }))
}

export async function getAgentDetailView(userId: string, agentId: string): Promise<AgentDetailData | null> {
  const agent = (await (await autonomousAgentsCol()).findOne({ id: agentId, userId })) as unknown as AutonomousAgentDoc | null
  if (!agent) return null
  const runs = (await (await agentRunsCol())
    .find({ agentId })
    .sort({ createdAt: -1 })
    .limit(25)
    .toArray()) as unknown as AgentRunDoc[]
  const cost = (await getAgentCosts()).runCost
  const denial = entitlementDenial(await authorizeAgent(userId, agent.kind))
  return {
    agent: toAgentView(agent, await projectName(agent.projectId), runs[0] ?? null),
    runs: runs.map(toRunView),
    cost,
    enabled: isAutonomousAgentsEnabled(),
    planDenied: denial?.message ?? null,
  }
}

/** The plan denial for the agent surface, or null when it is included. */
export async function agentPlanDenial(userId: string): Promise<string | null> {
  return entitlementDenial(await authorizeAgent(userId, "start"))?.message ?? null
}

export async function getAgentsPageData(userId: string): Promise<AgentsPageData> {
  const enabled = isAutonomousAgentsEnabled()
  const costs = await getAgentCosts()
  const denial = await agentPlanDenial(userId)
  if (denial) {
    // A locked surface must not ship its rows to the browser: the page renders
    // a sealed cover instead, so only the count of kept agents is returned.
    const agentCount = await (await autonomousAgentsCol()).countDocuments({ userId })
    return {
      agents: [],
      projects: [],
      cost: costs.runCost,
      enabled,
      planDenied: denial,
      agentCount,
    }
  }
  const [agents, projects] = await Promise.all([listAgentViews(userId), listAgentProjects(userId)])
  return {
    agents,
    projects,
    cost: costs.runCost,
    enabled,
    planDenied: null,
    agentCount: agents.length,
  }
}

/** The latest completed reports, one row per run, for the dashboard and inbox. */
export async function listLatestAgentReports(userId: string, limit = 5): Promise<AgentReportsData["reports"]> {
  const runs = (await (await agentRunsCol())
    .find({ userId, status: "completed", report: { $exists: true } })
    .sort({ completedAt: -1, createdAt: -1 })
    .limit(Math.min(20, Math.max(1, limit)))
    .toArray()) as unknown as AgentRunDoc[]
  if (runs.length === 0) return []

  const agentIds = [...new Set(runs.map((run) => run.agentId))]
  const agents = (await (await autonomousAgentsCol())
    .find({ id: { $in: agentIds }, userId })
    .toArray()) as unknown as AutonomousAgentDoc[]
  const agentById = new Map(agents.map((agent) => [agent.id, agent]))
  const projects = await store.listProjects(userId)
  const projectNames = new Map(projects.map((project) => [project.id, targetName(project)]))

  return runs.map((run) => {
    const agent = agentById.get(run.agentId)
    return {
      runId: run.id,
      agentId: run.agentId,
      agentName: agent?.name ?? "Agent",
      kind: agent?.kind ?? run.kind,
      projectId: run.projectId,
      projectName: projectNames.get(run.projectId) ?? "this business",
      businessId: run.businessId ?? null,
      completedAt: run.completedAt ?? run.createdAt,
      summary: run.report?.summary ?? "",
      findings: run.report?.findings.length ?? 0,
      actions: run.report?.actions.length ?? 0,
      source: run.source ?? "manual",
    }
  })
}

/** Dashboard read. A locked plan gets no report rows at all. */
export async function getAgentReportsData(userId: string): Promise<AgentReportsData> {
  const enabled = isAutonomousAgentsEnabled()
  const denial = await agentPlanDenial(userId)
  if (!enabled || denial) {
    return { reports: [], enabled, planDenied: denial }
  }
  return { reports: await listLatestAgentReports(userId, 5), enabled, planDenied: null }
}

/** Change pause/resume, schedule, name or objective. */
export async function updateAgent(input: {
  userId: string
  agentId: string
  status?: AutonomousAgentStatus
  schedule?: AutonomousAgentSchedule
  intervalHours?: number
  notifyByEmail?: boolean
  name?: string
  objective?: string
}): Promise<AgentView> {
  assertEnabled()
  const col = await autonomousAgentsCol()
  const existing = (await col.findOne({ id: input.agentId, userId: input.userId })) as unknown as AutonomousAgentDoc | null
  if (!existing) throw new AppError("NOT_FOUND", "We couldn't find that agent.")

  const now = Date.now()
  const set: Record<string, unknown> = { updatedAt: now }
  const nextStatus = (input.status ?? existing.status) as AutonomousAgentStatus
  const nextSchedule = (input.schedule ?? existing.schedule) as AutonomousAgentSchedule
  let nextInterval = existing.intervalHours

  if (input.intervalHours !== undefined) {
    const normalized = normalizeIntervalHours(input.intervalHours)
    if (normalized === null) {
      throw new AppError("VALIDATION", "Choose how many hours between runs (1 to 168).")
    }
    nextInterval = normalized
    set.intervalHours = normalized
  }
  if (input.schedule === "custom" && normalizeIntervalHours(nextInterval) === null) {
    throw new AppError("VALIDATION", "Choose how many hours between runs (1 to 168).")
  }
  if (input.status !== undefined) {
    if (!isAgentStatus(input.status)) throw new AppError("VALIDATION", "Choose a valid agent status.")
    set.status = input.status
  }
  if (input.schedule !== undefined) {
    if (!isAgentSchedule(input.schedule)) throw new AppError("VALIDATION", "Choose a valid schedule.")
    set.schedule = input.schedule
  }
  if (input.status !== undefined || input.schedule !== undefined) {
    set.nextRunAt = nextStatus === "active" && isRecurring(nextSchedule) ? now : null
  }
  if (input.notifyByEmail !== undefined) set.notifyByEmail = Boolean(input.notifyByEmail)
  if (input.name !== undefined) {
    const name = cleanText(input.name, 120)
    if (!name) throw new AppError("VALIDATION", "Give the agent a name.")
    set.name = name
  }
  if (input.objective !== undefined) {
    const objective = cleanText(input.objective, 2_000)
    if (!objective) throw new AppError("VALIDATION", "Give the agent an objective.")
    set.objective = objective
  }

  const updated = (await col.findOneAndUpdate(
    { id: input.agentId, userId: input.userId },
    { $set: set },
    { returnDocument: "after" },
  )) as unknown as AutonomousAgentDoc | null
  if (!updated) throw new AppError("NOT_FOUND", "We couldn't find that agent.")
  const latest = (await (await agentRunsCol()).findOne({ agentId: input.agentId }, { sort: { createdAt: -1 } })) as unknown as AgentRunDoc | null
  return toAgentView(updated, await projectName(updated.projectId), latest)
}

/** Remove an agent and its history. Queued runs are refunded before they go. */
export async function deleteAgent(userId: string, agentId: string): Promise<void> {
  const agent = (await (await autonomousAgentsCol()).findOne({ id: agentId, userId })) as unknown as AutonomousAgentDoc | null
  if (!agent) throw new AppError("NOT_FOUND", "We couldn't find that agent.")
  const runsCol = await agentRunsCol()
  const running = await runsCol.findOne({ agentId, status: "running" })
  if (running) {
    throw new AppError("VALIDATION", "This agent is working. Wait for its current run to finish, then delete it.", 409)
  }
  const queued = (await runsCol.find({ agentId, status: "queued" }).toArray()) as unknown as AgentRunDoc[]
  for (const run of queued) await refundRun(run)
  await runsCol.deleteMany({ agentId })
  await (await autonomousAgentsCol()).deleteOne({ id: agentId, userId })
  logger.info("agents", "agent deleted", { userId, agentId })
}

/** Queue one run and charge its flat price. Returns the queued run. */
export async function enqueueAgentRun(input: {
  userId: string
  agentId: string
  source: "manual" | "schedule"
}): Promise<AgentRunDoc> {
  assertEnabled()
  const agent = (await (await autonomousAgentsCol()).findOne({
    id: input.agentId,
    userId: input.userId,
  })) as unknown as AutonomousAgentDoc | null
  if (!agent) throw new AppError("NOT_FOUND", "We couldn't find that agent.")
  if (input.source === "schedule" && agent.status !== "active") {
    throw new AppError("VALIDATION", "This agent is paused.", 409)
  }
  await checkPlan(input.userId, agent.kind)

  const runsCol = await agentRunsCol()
  const busy = await runsCol.findOne({ agentId: agent.id, status: { $in: ["queued", "running"] } })
  if (busy) throw new AppError("VALIDATION", "This agent is already working. Wait for its current run to finish.", 409)

  const cost = (await getAgentCosts()).runCost
  const available = await getAvailableCredits(input.userId)
  if (available < cost) throw new AgentCreditError(cost, available)

  const now = Date.now()
  const runId = `agentrun_${cryptoId()}`
  const chargeKey = cost > 0 ? `agent_run_${runId}` : undefined
  let charge: { subscriptionConsumed: number; permanentConsumed: number } | undefined
  if (cost > 0) {
    const result = await consumeCredits({
      userId: input.userId,
      amount: cost,
      transactionType: "ai_collaboration",
      idempotencyKey: chargeKey!,
      referenceType: "agent_run",
      referenceId: runId,
      projectId: agent.projectId,
      metadata: {
        reason: `Autonomous ${agent.kind} agent run`,
        feature: "autonomous_agents",
        kind: agent.kind,
        agentId: agent.id,
      },
    })
    if (!result.success) throw new AgentCreditError(cost, await getAvailableCredits(input.userId))
    charge = {
      subscriptionConsumed: result.subscriptionConsumed,
      permanentConsumed: result.permanentConsumed,
    }
  }

  const run: AgentRunDoc = {
    _id: new ObjectId(),
    id: runId,
    agentId: agent.id,
    userId: input.userId,
    projectId: agent.projectId,
    ...(agent.businessId ? { businessId: agent.businessId } : {}),
    kind: agent.kind,
    objective: agent.objective,
    status: "queued",
    source: input.source,
    attempt: 0,
    maxAttempts: MAX_RUN_ATTEMPTS,
    nextAttemptAt: now,
    ...(chargeKey ? { chargeKey } : {}),
    ...(charge ? { charge } : {}),
    createdAt: now,
    updatedAt: now,
  }
  try {
    await runsCol.insertOne(run)
  } catch (error) {
    if (chargeKey) await refundCharge(input.userId, runId, chargeKey, cost, agent.kind)
    throw error
  }
  return run
}

async function refundCharge(userId: string, runId: string, chargeKey: string, amount: number, kind: string): Promise<void> {
  if (amount <= 0) return
  try {
    await grantCredits({
      userId,
      creditType: "permanent",
      amount,
      transactionType: "other_reversal",
      idempotencyKey: `${chargeKey}_refund`,
      referenceType: "agent_run",
      referenceId: runId,
      metadata: { reason: "Autonomous agent run failed — automatic refund", feature: "autonomous_agents", kind },
    })
  } catch (error) {
    logger.warn("agents", "refund failed", {
      userId,
      runId,
      message: error instanceof Error ? error.message : String(error),
    })
  }
}

async function refundRun(run: AgentRunDoc): Promise<void> {
  if (!run.chargeKey) return
  const amount = (run.charge?.subscriptionConsumed ?? 0) + (run.charge?.permanentConsumed ?? 0)
  await refundCharge(run.userId, run.id, run.chargeKey, amount, run.kind)
}

/** Execute one claimed run. A retry stays queued; a final failure is refunded. */
async function executeClaimedRun(run: AgentRunDoc): Promise<"completed" | "failed" | "retry"> {
  const runsCol = await agentRunsCol()
  const agent = (await (await autonomousAgentsCol()).findOne({ id: run.agentId })) as unknown as AutonomousAgentDoc | null
  if (!agent) {
    await refundRun(run)
    await runsCol.updateOne(
      { id: run.id },
      {
        $set: { status: "failed", error: "The agent was removed before this run started.", completedAt: Date.now(), updatedAt: Date.now() },
        $unset: { leaseUntil: "" },
      },
    )
    return "failed"
  }

  try {
    const project = await store.getProject(run.projectId)
    const projectLabel = targetName(project ?? {})
    const result = await runAutonomousAgentTurn({
      run,
      agent,
      projectName: projectLabel,
      connectedBusiness: connectedProject(project ?? {}),
    })
    const finishedAt = Date.now()
    await runsCol.updateOne(
      { id: run.id },
      {
        $set: { status: "completed", report: result.report, engine: result.engine, completedAt: finishedAt, updatedAt: finishedAt },
        $unset: { leaseUntil: "", error: "" },
      },
    )
    const latestAgent = (await (await autonomousAgentsCol()).findOne({ id: agent.id })) as unknown as AutonomousAgentDoc | null
    await (await autonomousAgentsCol()).updateOne(
      { id: agent.id },
      {
        $set: {
          lastRunAt: finishedAt,
          lastError: null,
          nextRunAt:
            latestAgent?.status === "active" && isRecurring(latestAgent.schedule)
              ? nextRunAtFor(latestAgent.schedule, finishedAt, latestAgent.intervalHours)
              : null,
          updatedAt: finishedAt,
        },
      },
    )
    try {
      await sendScheduledAgentReportEmail({
        run,
        agent,
        projectName: projectLabel,
        report: result.report,
      })
    } catch (error) {
      logger.warn("agents", "report notification failed", {
        userId: run.userId,
        agentId: agent.id,
        runId: run.id,
        message: error instanceof Error ? error.message : String(error),
      })
    }
    logger.info("agents", "run completed", { userId: run.userId, agentId: agent.id, runId: run.id })
    return "completed"
  } catch (error) {
    const message = (error instanceof Error ? error.message : String(error)).replace(/\s+/g, " ").slice(0, 500)
    if (run.attempt < run.maxAttempts) {
      await runsCol.updateOne(
        { id: run.id },
        {
          $set: { status: "queued", error: message, nextAttemptAt: Date.now() + 60_000, updatedAt: Date.now() },
          $unset: { leaseUntil: "" },
        },
      )
      return "retry"
    }

    await refundRun(run)
    await runsCol.updateOne(
      { id: run.id },
      { $set: { status: "failed", error: message, completedAt: Date.now(), updatedAt: Date.now() }, $unset: { leaseUntil: "" } },
    )
    const latestAgent = (await (await autonomousAgentsCol()).findOne({ id: agent.id })) as unknown as AutonomousAgentDoc | null
    await (await autonomousAgentsCol()).updateOne(
      { id: agent.id },
      {
        $set: {
          lastError: message,
          nextRunAt:
            latestAgent?.status === "active" && isRecurring(latestAgent.schedule)
              ? nextRunAtFor(latestAgent.schedule, Date.now(), latestAgent.intervalHours)
              : null,
          updatedAt: Date.now(),
        },
      },
    )
    logger.warn("agents", "run failed", { userId: run.userId, agentId: agent.id, runId: run.id, message })
    return "failed"
  }
}

/** Worker: claim queued runs, execute their read-only turns concurrently, persist the reports. */
export async function processAgentRuns(input: { limit?: number } = {}): Promise<{
  processed: number
  completed: number
  failed: number
}> {
  if (!isAutonomousAgentsEnabled()) return { processed: 0, completed: 0, failed: 0 }
  const runsCol = await agentRunsCol()
  const now = Date.now()
  await runsCol.updateMany(
    { status: "running", leaseUntil: { $lt: now } },
    { $set: { status: "queued", nextAttemptAt: now, updatedAt: now }, $unset: { leaseUntil: "" } },
  )

  const limit = Math.min(5, Math.max(1, input.limit ?? 3))
  const claimed: AgentRunDoc[] = []
  for (let index = 0; index < limit; index += 1) {
    const run = (await runsCol.findOneAndUpdate(
      { status: "queued", nextAttemptAt: { $lte: now } },
      {
        $set: { status: "running", leaseUntil: now + RUN_LEASE_MS, startedAt: now, updatedAt: now },
        $inc: { attempt: 1 },
      },
      { sort: { createdAt: 1 }, returnDocument: "after" },
    )) as unknown as AgentRunDoc | null
    if (!run) break
    claimed.push(run)
  }

  const outcomes = await Promise.allSettled(claimed.map(executeClaimedRun))
  let completed = 0
  let failed = 0
  for (const outcome of outcomes) {
    if (outcome.status === "fulfilled" && outcome.value === "completed") completed += 1
    else if (outcome.status === "fulfilled" && outcome.value === "failed") failed += 1
    else if (outcome.status === "rejected") {
      failed += 1
      logger.error("agents", "run worker crashed", {
        message: outcome.reason instanceof Error ? outcome.reason.message : String(outcome.reason),
      })
    }
  }
  return { processed: claimed.length, completed, failed }
}

/** Enqueue every active agent whose schedule is due. */
export async function processDueAgents(input: { limit?: number } = {}): Promise<{ enqueued: number; paused: number }> {
  if (!isAutonomousAgentsEnabled()) return { enqueued: 0, paused: 0 }
  const col = await autonomousAgentsCol()
  const now = Date.now()
  const due = (await col
    .find({ status: "active", nextRunAt: { $ne: null, $lte: now } })
    .sort({ nextRunAt: 1 })
    .limit(Math.min(10, Math.max(1, input.limit ?? 3)))
    .toArray()) as unknown as AutonomousAgentDoc[]

  let enqueued = 0
  let paused = 0
  for (const agent of due) {
    if (!isRecurring(agent.schedule)) continue
    const claimed = (await col.findOneAndUpdate(
      { id: agent.id, status: "active", nextRunAt: { $lte: now } },
      { $set: { nextRunAt: nextRunAtFor(agent.schedule, now, agent.intervalHours), updatedAt: now } },
      { returnDocument: "after" },
    )) as unknown as AutonomousAgentDoc | null
    if (!claimed) continue

    try {
      await enqueueAgentRun({ userId: claimed.userId, agentId: claimed.id, source: "schedule" })
      enqueued += 1
    } catch (error) {
      if (error instanceof AgentCreditError) {
        await col.updateOne(
          { id: claimed.id },
          {
            $set: {
              status: "paused",
              nextRunAt: null,
              lastError: `Paused: not enough credits for the next run (${error.required.toLocaleString()} needed, ${error.available.toLocaleString()} available).`,
              updatedAt: Date.now(),
            },
          },
        )
        paused += 1
        logger.warn("agents", "agent paused for credits", { userId: claimed.userId, agentId: claimed.id })
      } else {
        await col.updateOne(
          { id: claimed.id },
          {
            $set: {
              lastError: error instanceof Error ? error.message.slice(0, 500) : "The scheduled run could not be queued.",
              updatedAt: Date.now(),
            },
          },
        )
        logger.warn("agents", "scheduled run could not be queued", {
          userId: claimed.userId,
          agentId: claimed.id,
          message: error instanceof Error ? error.message : String(error),
        })
      }
    }
  }
  return { enqueued, paused }
}

/** Cron and route fast-path entry point. */
export async function runAgentSweep(input: { limit?: number } = {}): Promise<{
  disabled: boolean
  enqueued: number
  paused: number
  processed: number
  completed: number
  failed: number
}> {
  if (!isAutonomousAgentsEnabled()) {
    return { disabled: true, enqueued: 0, paused: 0, processed: 0, completed: 0, failed: 0 }
  }
  const due = await processDueAgents({ limit: input.limit })
  const runs = await processAgentRuns({ limit: input.limit })
  return { disabled: false, ...due, ...runs }
}
