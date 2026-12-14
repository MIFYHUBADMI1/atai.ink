import "server-only"

import { ObjectId } from "mongodb"
import { agentFindingsCol, agentTasksCol, growthTasksCol } from "@/lib/db/collections"
import { cryptoId } from "@/lib/store/id"
import { AppError } from "@/lib/errors"
import { createGrowthTask } from "@/lib/marketing/tasks/service"
import { notifyAgentEvent } from "./triggers"
import { recordActivity } from "./activity"
import type {
  AgentReport,
  AgentTaskDoc,
  AgentTaskKind,
  AgentTaskRisk,
  AgentTaskStatus,
  AutonomousAgentKind,
} from "@/lib/types/autonomous-agents"

const TERMINAL: AgentTaskStatus[] = ["completed", "failed", "cancelled", "rejected"]
const NEEDS_DECISION: AgentTaskStatus[] = ["proposed", "awaiting_approval", "approved"]
const APPROVAL_TTL_MS = 7 * 24 * 60 * 60 * 1000

export interface AgentTaskView {
  id: string
  projectId: string
  businessId: string | null
  title: string
  detail: string
  kind: AgentTaskKind
  risk: AgentTaskRisk
  requiresApproval: boolean
  status: AgentTaskStatus
  priority: "low" | "medium" | "high"
  expectedOutcome: string | null
  assignedTo: "agent" | "cofounder" | "owner"
  sourceAgentId: string
  sourceAgentKind: AutonomousAgentKind
  sourceRunId: string | null
  findingIds: string[]
  approval: AgentTaskDoc["approval"] | null
  execution: AgentTaskDoc["execution"] | null
  createdAt: number
  updatedAt: number
  completedAt: number | null
}

export function normalizeTaskKey(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 160)
}

export function toTaskView(doc: AgentTaskDoc): AgentTaskView {
  return {
    id: doc.id,
    projectId: doc.projectId,
    businessId: doc.businessId ?? null,
    title: doc.title,
    detail: doc.detail,
    kind: doc.kind,
    risk: doc.risk,
    requiresApproval: doc.requiresApproval,
    status: doc.status,
    priority: doc.priority,
    expectedOutcome: doc.expectedOutcome ?? null,
    assignedTo: doc.assignedTo,
    sourceAgentId: doc.sourceAgentId,
    sourceAgentKind: doc.sourceAgentKind,
    sourceRunId: doc.sourceRunId ?? null,
    findingIds: doc.findingIds ?? [],
    approval: doc.approval ?? null,
    execution: doc.execution ?? null,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
    completedAt: doc.completedAt ?? null,
  }
}

function classifyTaskKind(text: string): { kind: AgentTaskKind; risk: AgentTaskRisk; assignedTo: AgentTaskDoc["assignedTo"] } {
  if (/seo|search|audit|sitemap|index/i.test(text)) return { kind: "seo_audit", risk: "high", assignedTo: "cofounder" }
  if (/content|post|article|copy|email|campaign|social/i.test(text)) {
    return { kind: "content_draft", risk: "medium", assignedTo: "cofounder" }
  }
  if (/fix|improve|optimize|optimise|update|change|add|remove|setup|set up/i.test(text)) {
    return { kind: "growth_task", risk: "low", assignedTo: "agent" }
  }
  return { kind: "manual", risk: "low", assignedTo: "owner" }
}

export async function proposeTask(input: {
  userId: string
  projectId: string
  businessId?: string
  title: string
  detail: string
  kind?: AgentTaskKind
  risk?: AgentTaskRisk
  priority?: "low" | "medium" | "high"
  expectedOutcome?: string
  assignedTo?: AgentTaskDoc["assignedTo"]
  sourceAgentId: string
  sourceAgentKind: AutonomousAgentKind
  sourceRunId?: string
  findingIds?: string[]
}): Promise<{ task: AgentTaskView; created: boolean }> {
  const title = input.title.replace(/\s+/g, " ").trim().slice(0, 160)
  const detail = input.detail.replace(/\s+/g, " ").trim().slice(0, 1_200)
  if (!title || !detail) throw new AppError("VALIDATION", "A task needs a title and a detail.")
  const dedupeKey = normalizeTaskKey(title)
  const col = await agentTasksCol()
  const existing = (await col.findOne({
    projectId: input.projectId,
    dedupeKey,
    status: { $nin: TERMINAL },
  })) as unknown as AgentTaskDoc | null
  if (existing) return { task: toTaskView(existing), created: false }

  const classification = classifyTaskKind(`${title} ${detail}`)
  const kind = input.kind ?? classification.kind
  const risk = input.risk ?? classification.risk
  const now = Date.now()
  const doc: AgentTaskDoc = {
    _id: new ObjectId(),
    id: `agenttask_${cryptoId()}`,
    userId: input.userId,
    projectId: input.projectId,
    ...(input.businessId ? { businessId: input.businessId } : {}),
    title,
    detail,
    kind,
    risk,
    requiresApproval: true,
    status: "proposed",
    priority: input.priority ?? "medium",
    ...(input.expectedOutcome ? { expectedOutcome: input.expectedOutcome.slice(0, 400) } : {}),
    assignedTo: input.assignedTo ?? classification.assignedTo,
    sourceAgentId: input.sourceAgentId,
    sourceAgentKind: input.sourceAgentKind,
    ...(input.sourceRunId ? { sourceRunId: input.sourceRunId } : {}),
    findingIds: input.findingIds ?? [],
    dedupeKey,
    approval: { requestedAt: now, expiresAt: now + APPROVAL_TTL_MS },
    execution: { status: "idle", idempotencyKey: `agent_task_${cryptoId()}` },
    createdAt: now,
    updatedAt: now,
  }
  try {
    await col.insertOne(doc)
  } catch {
    const raced = (await col.findOne({
      projectId: input.projectId,
      dedupeKey,
      status: { $nin: TERMINAL },
    })) as unknown as AgentTaskDoc | null
    if (raced) return { task: toTaskView(raced), created: false }
    throw new AppError("VALIDATION", "Could not create the task. Try again.")
  }
  if (doc.findingIds.length > 0) {
    await (await agentFindingsCol()).updateMany(
      { id: { $in: doc.findingIds }, userId: input.userId },
      { $addToSet: { relatedTaskIds: doc.id }, $set: { updatedAt: now } },
    )
  }
  await recordActivity({
    userId: input.userId,
    projectId: input.projectId,
    ...(input.businessId ? { businessId: input.businessId } : {}),
    agentId: input.sourceAgentId,
    kind: "task_proposed",
    title: `Task proposed: ${title}`,
    detail: `${input.sourceAgentKind} proposed a ${kind} task. It needs your approval.`,
    href: `/agents/${input.sourceAgentId}`,
  })
  return { task: toTaskView(doc), created: true }
}

/** The Brief agent is the coordinator: its `do` actions become proposed tasks.
 * Other agents only write findings, so the team does not create five duplicate
 * task lists. */
export async function proposeTasksFromReport(input: {
  userId: string
  projectId: string
  businessId?: string
  agentId: string
  kind: AutonomousAgentKind
  runId: string
  report: AgentReport
  findingIds: string[]
}): Promise<AgentTaskView[]> {
  if (input.kind !== "brief") return []
  const tasks: AgentTaskView[] = []
  for (const action of input.report.actions) {
    if (action.kind !== "do") continue
    const { task } = await proposeTask({
      userId: input.userId,
      projectId: input.projectId,
      ...(input.businessId ? { businessId: input.businessId } : {}),
      title: action.title,
      detail: action.detail,
      priority: /urgent|critical|now|immediately/i.test(`${action.title} ${action.detail}`) ? "high" : "medium",
      sourceAgentId: input.agentId,
      sourceAgentKind: input.kind,
      sourceRunId: input.runId,
      findingIds: input.findingIds,
    })
    tasks.push(task)
  }
  return tasks
}

/** A proposal nobody answered inside its window stops being actionable. The
 * sweep closes it so the task list and inbox do not keep offering an approval
 * that can only fail. */
export async function expireStaleTaskProposals(now = Date.now()): Promise<number> {
  const result = await (await agentTasksCol()).updateMany(
    {
      status: { $in: ["proposed", "awaiting_approval"] },
      "approval.expiresAt": { $lt: now },
    },
    {
      $set: {
        status: "cancelled",
        updatedAt: now,
        "approval.note": "Expired before a decision.",
      },
    },
  )
  return result.modifiedCount
}

export async function listTasks(
  userId: string,
  options: { projectId?: string; status?: AgentTaskStatus | "open"; limit?: number } = {},
): Promise<AgentTaskView[]> {
  const filter: Record<string, unknown> = { userId }
  if (options.projectId) filter.projectId = options.projectId
  if (options.status === "open") filter.status = { $nin: TERMINAL }
  else if (options.status) filter.status = options.status
  const docs = (await (await agentTasksCol())
    .find(filter)
    .sort({ updatedAt: -1 })
    .limit(Math.min(100, Math.max(1, options.limit ?? 40)))
    .toArray()) as unknown as AgentTaskDoc[]
  return docs.map(toTaskView)
}

export async function getTask(userId: string, taskId: string): Promise<AgentTaskView | null> {
  const doc = (await (await agentTasksCol()).findOne({ id: taskId, userId })) as unknown as AgentTaskDoc | null
  return doc ? toTaskView(doc) : null
}

async function decide(input: {
  userId: string
  taskId: string
  from: AgentTaskStatus[]
  to: AgentTaskStatus
  note?: string
}): Promise<AgentTaskDoc> {
  const col = await agentTasksCol()
  const now = Date.now()
  const existing = (await col.findOne({ id: input.taskId, userId: input.userId })) as unknown as AgentTaskDoc | null
  if (!existing) throw new AppError("NOT_FOUND", "We couldn't find that task.")
  if (!input.from.includes(existing.status)) {
    throw new AppError("VALIDATION", `This task is ${existing.status} and cannot be changed that way.`, 409)
  }
  if (existing.approval?.expiresAt && existing.approval.expiresAt < now && input.to === "approved") {
    throw new AppError("VALIDATION", "This proposal has expired. Ask the agent to propose it again.", 409)
  }
  const updated = (await col.findOneAndUpdate(
    { id: input.taskId, userId: input.userId, status: { $in: input.from } },
    {
      $set: {
        status: input.to,
        updatedAt: now,
        "approval.decidedAt": now,
        "approval.decidedBy": input.userId,
        ...(input.note ? { "approval.note": input.note.slice(0, 500) } : {}),
      },
    },
    { returnDocument: "after" },
  )) as unknown as AgentTaskDoc | null
  if (!updated) throw new AppError("VALIDATION", "The task changed before your decision landed. Reload and try again.", 409)
  return updated
}

export async function approveTask(userId: string, taskId: string, note?: string): Promise<AgentTaskView> {
  const task = await decide({ userId, taskId, from: ["proposed", "awaiting_approval"], to: "approved", note })
  await recordActivity({
    userId,
    projectId: task.projectId,
    ...(task.businessId ? { businessId: task.businessId } : {}),
    agentId: task.sourceAgentId,
    kind: "task_approved",
    title: `Task approved: ${task.title}`,
    detail: task.kind === "growth_task" ? "It can now be executed." : "Open it in Atai to carry it out.",
    href: `/agents/${task.sourceAgentId}`,
  })
  return toTaskView(task)
}

export async function rejectTask(userId: string, taskId: string, note?: string): Promise<AgentTaskView> {
  const task = await decide({ userId, taskId, from: ["proposed", "awaiting_approval", "approved"], to: "rejected", note })
  await recordActivity({
    userId,
    projectId: task.projectId,
    ...(task.businessId ? { businessId: task.businessId } : {}),
    agentId: task.sourceAgentId,
    kind: "task_rejected",
    title: `Task rejected: ${task.title}`,
    href: `/agents/${task.sourceAgentId}`,
  })
  return toTaskView(task)
}

/** Execute an approved task. Only low-risk internal work (a growth task) is
 * executed here; anything that spends credits or changes the site is handed
 * back to the founder instead of being faked. */
export async function executeTask(userId: string, taskId: string): Promise<AgentTaskView> {
  const col = await agentTasksCol()
  const task = (await col.findOne({ id: taskId, userId })) as unknown as AgentTaskDoc | null
  if (!task) throw new AppError("NOT_FOUND", "We couldn't find that task.")
  if (task.kind !== "growth_task") {
    throw new AppError(
      "VALIDATION",
      task.kind === "manual"
        ? "This task is carried out by you. Open it and mark it done when it is finished."
        : "This task runs in Atai and may spend credits. Open it there to run it.",
      422,
    )
  }
  const claimed = (await col.findOneAndUpdate(
    { id: taskId, userId, status: "approved" },
    {
      $set: {
        status: "in_progress",
        updatedAt: Date.now(),
        "execution.status": "running",
        "execution.startedAt": Date.now(),
      },
    },
    { returnDocument: "after" },
  )) as unknown as AgentTaskDoc | null
  if (!claimed) throw new AppError("VALIDATION", "Only an approved task can be executed.", 409)

  const idempotencyKey = claimed.execution?.idempotencyKey ?? `agent_task_${claimed.id}`
  try {
    const existing = await (await growthTasksCol()).findOne({
      projectId: claimed.projectId,
      sourceNextStepId: idempotencyKey,
    })
    if (!existing) {
      await createGrowthTask({
        userId,
        projectId: claimed.projectId,
        title: claimed.title,
        detail: claimed.detail,
        priority: claimed.priority,
        origin: "ai_generated",
        sourceNextStepId: idempotencyKey,
      })
    }
    const completedAt = Date.now()
    const completed = (await col.findOneAndUpdate(
      { id: taskId },
      {
        $set: {
          status: "completed",
          completedAt,
          updatedAt: completedAt,
          "execution.status": "completed",
          "execution.completedAt": completedAt,
          "execution.result": "Added to your growth task list.",
        },
      },
      { returnDocument: "after" },
    )) as unknown as AgentTaskDoc | null
    await recordActivity({
      userId,
      projectId: claimed.projectId,
      ...(claimed.businessId ? { businessId: claimed.businessId } : {}),
      agentId: claimed.sourceAgentId,
      kind: "task_executed",
      title: `Task completed: ${claimed.title}`,
      detail: "Added to your growth task list.",
      href: "/market/tasks",
    })
    await notifyAgentEvent({
      userId,
      projectId: claimed.projectId,
      ...(claimed.businessId ? { businessId: claimed.businessId } : {}),
      type: "task_completed",
      dedupeKey: `task_completed:${claimed.projectId}:${claimed.id}`,
      payload: { taskId: claimed.id, title: claimed.title },
    })
    return toTaskView(completed ?? claimed)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    await col.updateOne(
      { id: taskId },
      {
        $set: {
          status: "failed",
          updatedAt: Date.now(),
          "execution.status": "failed",
          "execution.error": message.slice(0, 400),
        },
      },
    )
    await recordActivity({
      userId,
      projectId: claimed.projectId,
      ...(claimed.businessId ? { businessId: claimed.businessId } : {}),
      agentId: claimed.sourceAgentId,
      kind: "task_failed",
      title: `Task failed: ${claimed.title}`,
      detail: message.slice(0, 300),
      href: `/agents/${claimed.sourceAgentId}`,
    })
    throw new AppError("VALIDATION", "The task could not be executed. It is marked failed and nothing was charged.", 500)
  }
}

/** Mark a task done when the founder carried it out (or it needed no code). */
export async function completeTask(userId: string, taskId: string, note?: string): Promise<AgentTaskView> {
  const col = await agentTasksCol()
  const now = Date.now()
  const updated = (await col.findOneAndUpdate(
    { id: taskId, userId, status: { $in: ["approved", "in_progress", "proposed"] } },
    {
      $set: {
        status: "completed",
        completedAt: now,
        updatedAt: now,
        "execution.status": "completed",
        "execution.completedAt": now,
        ...(note ? { "execution.result": note.slice(0, 400) } : {}),
      },
    },
    { returnDocument: "after" },
  )) as unknown as AgentTaskDoc | null
  if (!updated) throw new AppError("VALIDATION", "This task cannot be marked done from its current state.", 409)
  await recordActivity({
    userId,
    projectId: updated.projectId,
    ...(updated.businessId ? { businessId: updated.businessId } : {}),
    agentId: updated.sourceAgentId,
    kind: "task_executed",
    title: `Task done: ${updated.title}`,
    href: `/agents/${updated.sourceAgentId}`,
  })
  await notifyAgentEvent({
    userId,
    projectId: updated.projectId,
    ...(updated.businessId ? { businessId: updated.businessId } : {}),
    type: "task_completed",
    dedupeKey: `task_completed:${updated.projectId}:${updated.id}`,
    payload: { taskId: updated.id, title: updated.title },
  })
  return toTaskView(updated)
}

export async function cancelTask(userId: string, taskId: string): Promise<AgentTaskView> {
  const updated = (await (await agentTasksCol()).findOneAndUpdate(
    { id: taskId, userId, status: { $nin: TERMINAL } },
    { $set: { status: "cancelled", updatedAt: Date.now() } },
    { returnDocument: "after" },
  )) as unknown as AgentTaskDoc | null
  if (!updated) throw new AppError("VALIDATION", "This task cannot be cancelled from its current state.", 409)
  return toTaskView(updated)
}

export async function countOpenTasks(userId: string, projectId?: string): Promise<number> {
  return (await agentTasksCol()).countDocuments({
    userId,
    ...(projectId ? { projectId } : {}),
    status: { $in: NEEDS_DECISION },
  })
}
