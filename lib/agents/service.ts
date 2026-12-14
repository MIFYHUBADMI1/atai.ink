import "server-only"

import { ObjectId } from "mongodb"
import {
  agentMetricSnapshotsCol,
  agentReportSharesCol,
  agentRunsCol,
  agentSweepsCol,
  agentTasksCol,
  autonomousAgentsCol,
} from "@/lib/db/collections"
import { store, cryptoId } from "@/lib/store/store"
import { AppError } from "@/lib/errors"
import { logger } from "@/lib/logging/logger"
import { authorizeAgent, entitlementDenial } from "@/lib/billing/entitlements/require"
import { consumeCredits, getAvailableCredits } from "@/lib/billing/credit-service"
import { refundAgentCharge, refundAgentRunCharge } from "./refunds"
import { getAgentCosts } from "@/lib/billing/runtime-config"
import type {
  AgentBudget,
  AgentMetricSnapshotDoc,
  AgentRunDoc,
  AgentRunSource,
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
import { sendAgentProblemEmail, sendAgentReportEmail } from "./notifications"
import { describeRunTrigger } from "./labels"
import { AgentBudgetError, agentBudgetStatus, assertWithinBudget } from "./budgets"
import { countOpenFindings, ingestMeasuredFindings, ingestReportFindings, listFindings } from "./findings"
import { listActivity, recordActivity } from "./activity"
import { countOpenTasks, expireStaleTaskProposals, listTasks, proposeTasksFromReport } from "./tasks"
import { routeEventKinds, takePendingEvents } from "./events"
import type {
  AgentActivityView,
  AgentDetailData,
  AgentReportsData,
  AgentsPageData,
  AgentTeamStats,
  AgentView,
} from "./views"
import { toAgentView, toRunView } from "./views"

const RUN_LEASE_MS = 300_000
const MAX_RUN_ATTEMPTS = 2
const MAX_CONCURRENT_PER_PROJECT = 2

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

export { AgentBudgetError }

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

function activityView(doc: {
  id: string
  projectId: string
  businessId?: string
  agentId?: string
  kind: AgentActivityView["kind"]
  title: string
  detail?: string
  href?: string
  at: number
}): AgentActivityView {
  return {
    id: doc.id,
    projectId: doc.projectId,
    businessId: doc.businessId ?? null,
    agentId: doc.agentId ?? null,
    kind: doc.kind,
    title: doc.title,
    detail: doc.detail ?? null,
    href: doc.href ?? null,
    at: doc.at,
  }
}

function emptyStats(): AgentTeamStats {
  return {
    agentCount: 0,
    activeCount: 0,
    pausedCount: 0,
    workingCount: 0,
    openFindings: 0,
    highFindings: 0,
    openTasks: 0,
    lastRunAt: null,
  }
}

/** Validate and persist a new agent. One business gets at most one agent of a
 * kind, so the team does not grow five copies of the same worker. */
export async function createAgent(input: {
  userId: string
  projectId: string
  kind: AutonomousAgentKind
  schedule?: AutonomousAgentSchedule
  intervalHours?: number
  notifyByEmail?: boolean
  name?: string
  objective?: string
  budget?: AgentBudget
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

  const existing = (await (await autonomousAgentsCol()).findOne({
    userId: input.userId,
    projectId: input.projectId,
    kind: input.kind,
  })) as unknown as AutonomousAgentDoc | null
  if (existing) {
    throw new AppError(
      "VALIDATION",
      `This business already has a ${input.kind} agent. Edit that one instead of starting a second.`,
      409,
    )
  }

  const now = Date.now()
  const id = `agent_${cryptoId()}`
  const name = cleanText(input.name, 120) || defaultAgentName(input.kind, targetName(project))
  const objective = cleanText(input.objective, 2_000) || AGENT_DEFAULT_OBJECTIVES[input.kind]
  const budget = normalizeBudget(input.budget)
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
    ...(budget ? { budget } : {}),
    nextRunAt: schedule === "manual" ? null : now,
    lastRunAt: null,
    lastError: null,
    createdAt: now,
    updatedAt: now,
  }
  try {
    await (await autonomousAgentsCol()).insertOne(doc)
  } catch (error) {
    if (error instanceof Error && /E11000/.test(error.message)) {
      throw new AppError(
        "VALIDATION",
        `This business already has a ${input.kind} agent. Edit that one instead of starting a second.`,
        409,
      )
    }
    throw error
  }
  logger.info("agents", "agent created", {
    userId: input.userId,
    agentId: id,
    kind: input.kind,
    schedule,
    intervalHours,
  })
  return toAgentView(doc, targetName(project), null)
}

function normalizeBudget(input: AgentBudget | undefined): AgentBudget | undefined {
  if (!input) return undefined
  const budget: AgentBudget = {}
  if (typeof input.maxRunsPerDay === "number" && Number.isFinite(input.maxRunsPerDay)) {
    budget.maxRunsPerDay = Math.min(24, Math.max(1, Math.round(input.maxRunsPerDay)))
  }
  if (typeof input.maxCreditsPerDay === "number" && Number.isFinite(input.maxCreditsPerDay)) {
    budget.maxCreditsPerDay = Math.min(100_000, Math.max(0, Math.round(input.maxCreditsPerDay)))
  }
  return Object.keys(budget).length > 0 ? budget : undefined
}

export async function listAgentViews(userId: string, projectId?: string): Promise<AgentView[]> {
  const col = await autonomousAgentsCol()
  const agents = (await col
    .find({ userId, ...(projectId ? { projectId } : {}) })
    .sort({ updatedAt: -1 })
    .limit(50)
    .toArray()) as unknown as AutonomousAgentDoc[]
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
    businessId: project.businessId ?? null,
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
  const [findings, tasks, budget] = await Promise.all([
    listFindings(userId, { projectId: agent.projectId, limit: 25 }),
    listTasks(userId, { projectId: agent.projectId, limit: 25 }),
    agentBudgetStatus(agent),
  ])
  return {
    agent: toAgentView(agent, await projectName(agent.projectId), runs[0] ?? null),
    runs: runs.map(toRunView),
    findings,
    tasks,
    budget,
    cost,
    enabled: isAutonomousAgentsEnabled(),
    planDenied: denial?.message ?? null,
  }
}

/** The plan denial for the agent surface, or null when it is included. */
export async function agentPlanDenial(userId: string): Promise<string | null> {
  return entitlementDenial(await authorizeAgent(userId, "start"))?.message ?? null
}

export async function getAgentsPageData(
  userId: string,
  options: { projectId?: string } = {},
): Promise<AgentsPageData> {
  const enabled = isAutonomousAgentsEnabled()
  const costs = await getAgentCosts()
  const denial = await agentPlanDenial(userId)
  const scheduler = await schedulerHealth(userId, options.projectId)
  if (denial) {
    // A locked surface must not ship its rows to the browser: the page renders
    // a sealed cover instead, so only the count of kept agents is returned.
    const agentCount = await (await autonomousAgentsCol()).countDocuments({
      userId,
      ...(options.projectId ? { projectId: options.projectId } : {}),
    })
    return {
      agents: [],
      projects: [],
      findings: [],
      tasks: [],
      activity: [],
      stats: { ...emptyStats(), agentCount },
      scheduler,
      cost: costs.runCost,
      enabled,
      planDenied: denial,
      agentCount,
    }
  }
  const projectFilter = options.projectId ? { projectId: options.projectId } : {}
  const [agents, allProjects, findings, tasks, activity, openFindings, highFindings, openTasks] = await Promise.all([
    listAgentViews(userId, options.projectId),
    listAgentProjects(userId),
    listFindings(userId, { status: "open", limit: 20, ...projectFilter }),
    listTasks(userId, { status: "open", limit: 20, ...projectFilter }),
    listActivity(userId, { limit: 20, ...projectFilter }),
    countOpenFindings(userId, { ...projectFilter }),
    countOpenFindings(userId, { ...projectFilter, severity: "high" }),
    countOpenTasks(userId, options.projectId),
  ])
  const projects = options.projectId
    ? allProjects.filter((project) => project.id === options.projectId)
    : allProjects
  const stats: AgentTeamStats = {
    agentCount: agents.length,
    activeCount: agents.filter((agent) => agent.status === "active").length,
    pausedCount: agents.filter((agent) => agent.status === "paused").length,
    workingCount: agents.filter(
      (agent) => agent.latestRun?.status === "queued" || agent.latestRun?.status === "running",
    ).length,
    openFindings,
    highFindings,
    openTasks,
    lastRunAt: agents.reduce<number | null>(
      (latest, agent) => (agent.lastRunAt && (!latest || agent.lastRunAt > latest) ? agent.lastRunAt : latest),
      null,
    ),
  }
  return {
    agents,
    projects,
    findings,
    tasks,
    activity: activity.map(activityView),
    stats,
    scheduler,
    cost: costs.runCost,
    enabled,
    planDenied: null,
    agentCount: agents.length,
  }
}

async function schedulerHealth(userId: string, projectId?: string): Promise<AgentsPageData["scheduler"]> {
  const [sweep, next] = await Promise.all([
    (await (await agentSweepsCol()).findOne({ finishedAt: { $exists: true } }, { sort: { startedAt: -1 } })) as unknown as {
      finishedAt?: number
    } | null,
    (await (await autonomousAgentsCol()).findOne(
      { userId, ...(projectId ? { projectId } : {}), status: "active", nextRunAt: { $ne: null } },
      { sort: { nextRunAt: 1 }, projection: { nextRunAt: 1 } },
    )) as unknown as { nextRunAt?: number } | null,
  ])
  return { lastSweepAt: sweep?.finishedAt ?? null, nextRunAt: next?.nextRunAt ?? null, mode: "request" }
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

/** Change pause/resume, schedule, name, objective or budget. */
export async function updateAgent(input: {
  userId: string
  agentId: string
  status?: AutonomousAgentStatus
  schedule?: AutonomousAgentSchedule
  intervalHours?: number
  notifyByEmail?: boolean
  name?: string
  objective?: string
  budget?: AgentBudget
}): Promise<AgentView> {
  assertEnabled()
  const col = await autonomousAgentsCol()
  const existing = (await col.findOne({ id: input.agentId, userId: input.userId })) as unknown as AutonomousAgentDoc | null
  if (!existing) throw new AppError("NOT_FOUND", "We couldn't find that agent.")
  // Resuming or rescheduling a plan-gated agent must be refused, not silently
  // allowed until the next sweep pauses it. Pausing and deleting stay available.
  if (input.status === "active" || input.schedule !== undefined || input.intervalHours !== undefined) {
    await checkPlan(input.userId, existing.kind)
  }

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
    if (input.status === "active") set.pausedReason = null
  }
  if (input.schedule !== undefined) {
    if (!isAgentSchedule(input.schedule)) throw new AppError("VALIDATION", "Choose a valid schedule.")
    set.schedule = input.schedule
  }
  if (input.status !== undefined || input.schedule !== undefined) {
    set.nextRunAt = nextStatus === "active" && isRecurring(nextSchedule) ? now : null
  }
  if (input.notifyByEmail !== undefined) set.notifyByEmail = Boolean(input.notifyByEmail)
  if (input.budget !== undefined) {
    const budget = normalizeBudget(input.budget)
    if (budget) set.budget = budget
    else set.budget = null
  }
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

/** Remove an agent and its run history. Queued runs are refunded before they go.
 * Shared findings stay: they belong to the business, not to the worker. */
export async function deleteAgent(userId: string, agentId: string): Promise<void> {
  const agent = (await (await autonomousAgentsCol()).findOne({ id: agentId, userId })) as unknown as AutonomousAgentDoc | null
  if (!agent) throw new AppError("NOT_FOUND", "We couldn't find that agent.")
  const runsCol = await agentRunsCol()
  const running = await runsCol.findOne({ agentId, status: "running" })
  if (running) {
    throw new AppError("VALIDATION", "This agent is working. Wait for its current run to finish, then delete it.", 409)
  }
  const queued = (await runsCol.find({ agentId, status: "queued" }).toArray()) as unknown as AgentRunDoc[]
  for (const run of queued) await refundAgentRunCharge(run)
  await runsCol.deleteMany({ agentId })
  await (await agentReportSharesCol()).deleteMany({ agentId, userId })
  await (await agentTasksCol()).deleteMany({
    userId,
    sourceAgentId: agentId,
    status: { $in: ["proposed", "awaiting_approval", "approved"] },
  })
  await (await autonomousAgentsCol()).deleteOne({ id: agentId, userId })
  logger.info("agents", "agent deleted", { userId, agentId })
}

/** Queue one run and charge its flat price. The unique partial index on
 * `agent_runs.active` is the real "one run at a time" lock. */
export async function enqueueAgentRun(input: {
  userId: string
  agentId: string
  source: AgentRunSource
  eventId?: string
  trigger?: string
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

  const cost = (await getAgentCosts()).runCost
  await assertWithinBudget(agent, cost)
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
    active: true,
    ...(input.eventId ? { eventId: input.eventId } : {}),
    ...(input.trigger ? { trigger: input.trigger } : {}),
    ...(chargeKey ? { chargeKey } : {}),
    ...(charge ? { charge } : {}),
    creditsCharged: cost,
    createdAt: now,
    updatedAt: now,
  }
  try {
    await (await agentRunsCol()).insertOne(run)
  } catch (error) {
    if (chargeKey) {
      await refundAgentCharge({ userId: input.userId, runId, chargeKey, amount: cost, kind: agent.kind })
    }
    if (error instanceof Error && /E11000/.test(error.message)) {
      throw new AppError("VALIDATION", "This agent is already working. Wait for its current run to finish.", 409)
    }
    throw error
  }
  return run
}



async function persistSnapshot(snapshot: AgentMetricSnapshotDoc): Promise<void> {
  try {
    await (await agentMetricSnapshotsCol()).insertOne(snapshot)
  } catch (error) {
    if (!(error instanceof Error && /E11000/.test(error.message))) {
      logger.warn("agents", "snapshot persist failed", {
        snapshotId: snapshot.id,
        message: error instanceof Error ? error.message : String(error),
      })
    }
  }
}

/** Execute one claimed run. A retry stays queued; a final failure is refunded. */
async function executeClaimedRun(run: AgentRunDoc): Promise<"completed" | "failed" | "retry"> {
  const runsCol = await agentRunsCol()
  const agent = (await (await autonomousAgentsCol()).findOne({ id: run.agentId })) as unknown as AutonomousAgentDoc | null
  if (!agent) {
    await refundAgentRunCharge(run)
    await runsCol.updateOne(
      { id: run.id },
      {
        $set: {
          status: "failed",
          error: "The agent was removed before this run started.",
          active: false,
          completedAt: Date.now(),
          updatedAt: Date.now(),
        },
        $unset: { leaseUntil: "" },
      },
    )
    return "failed"
  }

  try {
    const project = await store.getProject(run.projectId)
    if (!project) throw new Error("The business this agent watches no longer exists.")
    const result = await runAutonomousAgentTurn({ run, agent, project })
    const finishedAt = Date.now()

    // A business or agent deleted while the turn was working must not get its
    // findings, tasks or snapshot written back. The run was paid for, so the
    // charge is reversed.
    const [agentStill, projectStill] = await Promise.all([
      (await autonomousAgentsCol()).findOne({ id: agent.id }, { projection: { id: 1 } }),
      store.getProject(run.projectId),
    ])
    if (!agentStill || !projectStill) {
      await refundAgentRunCharge(run)
      await runsCol.updateOne(
        { id: run.id },
        {
          $set: {
            status: "cancelled",
            error: "The business was deleted while this run was working.",
            active: false,
            completedAt: Date.now(),
            updatedAt: Date.now(),
          },
          $unset: { leaseUntil: "" },
        },
      )
      return "failed"
    }

    if (result.snapshot) await persistSnapshot(result.snapshot)
    const measured = result.snapshot
      ? await ingestMeasuredFindings({
          userId: run.userId,
          projectId: run.projectId,
          ...(run.businessId ? { businessId: run.businessId } : {}),
          agentId: agent.id,
          kind: agent.kind,
          runId: run.id,
          findings: result.measuredFindings,
          now: finishedAt,
        })
      : { created: [], updated: [] }
    const reportFindings = await ingestReportFindings({
      userId: run.userId,
      projectId: run.projectId,
      ...(run.businessId ? { businessId: run.businessId } : {}),
      agentId: agent.id,
      kind: agent.kind,
      runId: run.id,
      report: result.report,
      now: finishedAt,
    })
    const findingIds = [...new Set([...measured.created, ...measured.updated, ...reportFindings.created, ...reportFindings.updated])]
    const tasks = await proposeTasksFromReport({
      userId: run.userId,
      projectId: run.projectId,
      ...(run.businessId ? { businessId: run.businessId } : {}),
      agentId: agent.id,
      kind: agent.kind,
      runId: run.id,
      report: result.report,
      findingIds,
    })

    await runsCol.updateOne(
      { id: run.id },
      {
        $set: {
          status: "completed",
          report: result.report,
          engine: result.engine,
          trace: result.trace,
          ...(result.snapshot ? { snapshotId: result.snapshot.id } : {}),
          findingIds,
          completedAt: finishedAt,
          updatedAt: finishedAt,
          active: false,
        },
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
    await recordActivity({
      userId: run.userId,
      projectId: run.projectId,
      ...(run.businessId ? { businessId: run.businessId } : {}),
      agentId: agent.id,
      kind: "run_completed",
      title: `${agent.name} finished a run`,
      detail: `${result.report.findings.length} finding${result.report.findings.length === 1 ? "" : "s"}, ${result.report.actions.length} next step${result.report.actions.length === 1 ? "" : "s"}${tasks.length > 0 ? `, ${tasks.length} task proposed` : ""}.`,
      href: `/agents/${agent.id}?run=${run.id}`,
      at: finishedAt,
    })
    try {
      await sendAgentReportEmail({
        run,
        agent,
        projectName: targetName(project),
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

    const refunded = await refundAgentRunCharge(run)
    await runsCol.updateOne(
      { id: run.id },
      {
        $set: { status: "failed", error: message, active: false, completedAt: Date.now(), updatedAt: Date.now() },
        $unset: { leaseUntil: "" },
      },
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
    await recordActivity({
      userId: run.userId,
      projectId: run.projectId,
      ...(run.businessId ? { businessId: run.businessId } : {}),
      agentId: agent.id,
      kind: "run_failed",
      title: `${agent.name} could not finish its run`,
      detail: message.slice(0, 300),
      href: `/agents/${agent.id}`,
    })
    try {
      await sendAgentProblemEmail({
        agent,
        projectName: await projectName(run.projectId),
        kind: "failed",
        reason: message,
        trigger: describeRunTrigger(run.source, run.trigger),
        refunded,
        run,
      })
    } catch (error) {
      logger.warn("agents", "failure notification failed", {
        userId: run.userId,
        agentId: agent.id,
        runId: run.id,
        message: error instanceof Error ? error.message : String(error),
      })
    }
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
  // A terminal run must never keep the active slot; this repairs a crash that
  // happened between the terminal write and the slot release.
  await runsCol.updateMany(
    { active: true, status: { $in: ["completed", "failed", "cancelled"] } },
    { $set: { active: false } },
  )

  const limit = Math.min(5, Math.max(1, input.limit ?? 3))
  const claimed: AgentRunDoc[] = []
  for (let index = 0; index < limit; index += 1) {
    const run = (await runsCol.findOneAndUpdate(
      { status: "queued", active: true, nextAttemptAt: { $lte: now } },
      {
        $set: { status: "running", leaseUntil: now + RUN_LEASE_MS, startedAt: now, updatedAt: now },
        $inc: { attempt: 1 },
      },
      { sort: { createdAt: 1 }, returnDocument: "after" },
    )) as unknown as AgentRunDoc | null
    if (!run) break
    claimed.push(run)
  }

  // Per-business concurrency: one noisy business must not consume the worker.
  const byProject = new Map<string, AgentRunDoc[]>()
  for (const run of claimed) {
    const list = byProject.get(run.projectId) ?? []
    list.push(run)
    byProject.set(run.projectId, list)
  }
  const runnable: AgentRunDoc[] = []
  for (const [projectId, runs] of byProject) {
    const alreadyRunning = await runsCol.countDocuments({
      projectId,
      status: "running",
      id: { $nin: runs.map((run) => run.id) },
    })
    const room = Math.max(0, MAX_CONCURRENT_PER_PROJECT - alreadyRunning)
    runs.slice(0, room).forEach((run) => runnable.push(run))
    for (const overflow of runs.slice(room)) {
      await runsCol.updateOne(
        { id: overflow.id },
        {
          $set: { status: "queued", nextAttemptAt: now + 5_000, updatedAt: now },
          $inc: { attempt: -1 },
          $unset: { leaseUntil: "" },
        },
      )
    }
  }

  const outcomes = await Promise.allSettled(runnable.map(executeClaimedRun))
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
  return { processed: runnable.length, completed, failed }
}

async function pauseForReason(
  agent: AutonomousAgentDoc,
  reason: "credits" | "plan",
  message: string,
  trigger = "its schedule",
): Promise<void> {
  const wasPaused = agent.status === "paused"
  await (await autonomousAgentsCol()).updateOne(
    { id: agent.id },
    {
      $set: { status: "paused", pausedReason: reason, nextRunAt: null, lastError: message.slice(0, 500), updatedAt: Date.now() },
    },
  )
  if (!wasPaused) {
    try {
      await sendAgentProblemEmail({
        agent,
        projectName: await projectName(agent.projectId),
        kind: "paused",
        reason: message,
        trigger,
      })
    } catch (error) {
      logger.warn("agents", "pause notification failed", {
        userId: agent.userId,
        agentId: agent.id,
        message: error instanceof Error ? error.message : String(error),
      })
    }
  }
  await recordActivity({
    userId: agent.userId,
    projectId: agent.projectId,
    ...(agent.businessId ? { businessId: agent.businessId } : {}),
    agentId: agent.id,
    kind: "agent_paused",
    title: `${agent.name} paused`,
    detail: message.slice(0, 300),
    href: `/agents/${agent.id}`,
  })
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
        await pauseForReason(
          claimed,
          "credits",
          `Paused: not enough credits for the next run (${error.required.toLocaleString()} needed, ${error.available.toLocaleString()} available).`,
        )
        paused += 1
      } else if (error instanceof AppError && error.code === "PLAN_LIMIT") {
        await pauseForReason(claimed, "plan", error.message)
        paused += 1
      } else {
        // A busy agent or a spent daily budget is a normal deferral, not a
        // failure. Advance the schedule so the sweep does not retry the same
        // agent on every page view until the window frees.
        const now = Date.now()
        await col.updateOne(
          { id: claimed.id },
          {
            $set: {
              lastError: error instanceof Error ? error.message.slice(0, 500) : "The scheduled run could not be queued.",
              nextRunAt: isRecurring(claimed.schedule)
                ? nextRunAtFor(claimed.schedule, now, claimed.intervalHours)
                : null,
              updatedAt: now,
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

/** Turn due business events into targeted runs. An event wakes only the roles
 * its routing table names, and each agent still runs at most one turn. */
export async function dispatchAgentEvents(input: { limit?: number } = {}): Promise<{
  events: number
  enqueued: number
}> {
  if (!isAutonomousAgentsEnabled()) return { events: 0, enqueued: 0 }
  const events = await takePendingEvents(input.limit ?? 5)
  let enqueued = 0
  for (const event of events) {
    const kinds = routeEventKinds(event.type)
    if (kinds.length === 0) continue
    const agents = (await (await autonomousAgentsCol())
      .find({
        userId: event.userId,
        projectId: event.projectId,
        status: "active",
        kind: { $in: [...kinds] },
      })
      .toArray()) as unknown as AutonomousAgentDoc[]
    for (const agent of agents) {
      try {
        await enqueueAgentRun({
          userId: agent.userId,
          agentId: agent.id,
          source: "event",
          eventId: event.id,
          trigger: event.type,
        })
        enqueued += 1
      } catch (error) {
        if (error instanceof AgentCreditError) {
          await pauseForReason(
            agent,
            "credits",
            `Paused: not enough credits for an event-triggered run.`,
            describeRunTrigger("event", event.type),
          )
        } else if (error instanceof AppError && error.code === "PLAN_LIMIT") {
          await pauseForReason(agent, "plan", error.message, describeRunTrigger("event", event.type))
        } else {
          // Busy or over budget is normal: the event is recorded, the run waits.
          logger.info("agents", "event run skipped", {
            agentId: agent.id,
            eventId: event.id,
            message: error instanceof Error ? error.message : String(error),
          })
        }
      }
    }
    if (agents.length > 0) {
      await recordActivity({
        userId: event.userId,
        projectId: event.projectId,
        ...(event.businessId ? { businessId: event.businessId } : {}),
        kind: "event_triggered",
        title: `Event: ${event.type.replace(/_/g, " ")}`,
        detail: `Woke ${agents.length} agent${agents.length === 1 ? "" : "s"}.`,
        at: event.dispatchedAt ?? Date.now(),
      })
    }
  }
  return { events: events.length, enqueued }
}

/** Cron and route fast-path entry point. Every sweep is recorded so the UI can
 * state when the scheduler actually ran. */
export async function runAgentSweep(input: { limit?: number } = {}): Promise<{
  disabled: boolean
  enqueued: number
  paused: number
  processed: number
  completed: number
  failed: number
  eventsDispatched: number
}> {
  if (!isAutonomousAgentsEnabled()) {
    return { disabled: true, enqueued: 0, paused: 0, processed: 0, completed: 0, failed: 0, eventsDispatched: 0 }
  }
  const sweeps = await agentSweepsCol()
  const startedAt = Date.now()
  const sweep = {
    _id: new ObjectId(),
    id: `sweep_${cryptoId()}`,
    startedAt,
    enqueued: 0,
    paused: 0,
    processed: 0,
    completed: 0,
    failed: 0,
    eventsDispatched: 0,
    expiresAt: startedAt + 30 * 24 * 60 * 60 * 1000,
  }
  await sweeps.insertOne(sweep)
  try {
    try {
      const expiredTasks = await expireStaleTaskProposals(startedAt)
      if (expiredTasks > 0) {
        logger.info("agents", "expired task proposals", { count: expiredTasks })
      }
    } catch (error) {
      logger.warn("agents", "task expiry failed", {
        message: error instanceof Error ? error.message : String(error),
      })
    }
    const events = await dispatchAgentEvents({ limit: input.limit })
    const due = await processDueAgents({ limit: input.limit })
    const runs = await processAgentRuns({ limit: input.limit })
    await sweeps.updateOne(
      { id: sweep.id },
      {
        $set: {
          finishedAt: Date.now(),
          enqueued: due.enqueued,
          paused: due.paused,
          processed: runs.processed,
          completed: runs.completed,
          failed: runs.failed,
          eventsDispatched: events.enqueued,
        },
      },
    )
    return {
      disabled: false,
      enqueued: due.enqueued,
      paused: due.paused,
      processed: runs.processed,
      completed: runs.completed,
      failed: runs.failed,
      eventsDispatched: events.enqueued,
    }
  } catch (error) {
    await sweeps.updateOne(
      { id: sweep.id },
      {
        $set: {
          finishedAt: Date.now(),
          error: error instanceof Error ? error.message.slice(0, 500) : String(error),
        },
      },
    )
    throw error
  }
}

export { deleteAgentDataForBusiness, deleteAgentDataForProject } from "./cleanup"

export async function listAgentActivity(userId: string, projectId?: string): Promise<AgentActivityView[]> {
  const activity = await listActivity(userId, { ...(projectId ? { projectId } : {}), limit: 30 })
  return activity.map(activityView)
}
