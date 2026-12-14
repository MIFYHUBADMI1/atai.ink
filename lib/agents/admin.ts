import "server-only"

import { agentRunsCol, agentSweepsCol, autonomousAgentsCol } from "@/lib/db/collections"
import type { AgentRunStatus, AutonomousAgentKind } from "@/lib/types/autonomous-agents"

const DAY_MS = 24 * 60 * 60 * 1000

export interface AgentAdminAlert {
  level: "warning" | "info"
  code: "sweep_stale" | "sweep_failed" | "errors" | "paused"
  message: string
}

const SWEEP_STALE_MS = 26 * 60 * 60 * 1000

/** Operational alerts, computed from the same counts the overview shows. */
export function buildAgentAlerts(input: {
  now: number
  lastSweepAt: number | null
  lastSweepError: string | null
  recentErrorCount: number
  paused: number
}): AgentAdminAlert[] {
  const alerts: AgentAdminAlert[] = []
  if (input.lastSweepError) {
    alerts.push({ level: "warning", code: "sweep_failed", message: `The last sweep failed: ${input.lastSweepError.slice(0, 200)}` })
  }
  if (!input.lastSweepAt || input.now - input.lastSweepAt > SWEEP_STALE_MS) {
    alerts.push({
      level: "warning",
      code: "sweep_stale",
      message: "No agent sweep has run in over 26 hours. Check the daily cron and the scheduler health below.",
    })
  }
  if (input.recentErrorCount >= 5) {
    alerts.push({
      level: "warning",
      code: "errors",
      message: `${input.recentErrorCount} recent runs recorded an error. Review the list below for a shared cause.`,
    })
  }
  if (input.paused > 0) {
    alerts.push({
      level: "info",
      code: "paused",
      message: `${input.paused} agent${input.paused === 1 ? " is" : "s are"} paused. Credits or plan changes are the usual reasons.`,
    })
  }
  return alerts
}

export interface AgentAdminOverview {
  generatedAt: number
  alerts: AgentAdminAlert[]
  filter: { userId: string | null; projectId: string | null }
  agents: { total: number; active: number; paused: number }
  runs: {
    total: number
    queued: number
    running: number
    completed: number
    failed: number
    last24h: number
    retries: number
    avgDurationMs: number | null
  }
  credits: { consumedTotal: number; consumedLast24h: number }
  scheduler: {
    lastSweepAt: number | null
    lastSweepFinishedAt: number | null
    lastSweepError: string | null
    lastSweepEnqueued: number
    lastSweepProcessed: number
    lastSweepCompleted: number
    lastSweepFailed: number
    nextRunAt: number | null
  }
  recentErrors: Array<{
    id: string
    agentId: string
    userId: string
    projectId: string
    kind: AutonomousAgentKind
    error: string
    at: number
  }>
  tenants: Array<{
    userId: string
    projectId: string
    runs: number
    failed: number
    credits: number
    lastRunAt: number
  }>
}

interface CountRow {
  _id: string
  count: number
  credits: number
}

/** Administrator-only aggregate. It never returns a prompt, a report body or a
 * customer secret — only counts, ids, timings and error strings. */
export async function getAgentAdminOverview(input: {
  userId?: string
  projectId?: string
  now?: number
} = {}): Promise<AgentAdminOverview> {
  const now = input.now ?? Date.now()
  const tenantFilter: Record<string, string> = {}
  if (input.userId) tenantFilter.userId = input.userId
  if (input.projectId) tenantFilter.projectId = input.projectId

  const agents = await autonomousAgentsCol()
  const runs = await agentRunsCol()
  const sweeps = await agentSweepsCol()

  const [agentRows, runRows, latencyRow, last24hRow, creditsRow, retries, recentErrors, tenantRows, lastSweep, nextRun] =
    await Promise.all([
      agents
        .aggregate<CountRow>([{ $match: tenantFilter }, { $group: { _id: "$status", count: { $sum: 1 }, credits: { $sum: 0 } } }])
        .toArray(),
      runs
        .aggregate<CountRow>([
          { $match: tenantFilter },
          { $group: { _id: "$status", count: { $sum: 1 }, credits: { $sum: { $ifNull: ["$creditsCharged", 0] } } } },
        ])
        .toArray(),
      runs
        .aggregate<{ _id: null; avgMs: number | null }>([
          {
            $match: {
              ...tenantFilter,
              startedAt: { $type: "number" },
              completedAt: { $type: "number" },
            },
          },
          { $project: { ms: { $subtract: ["$completedAt", "$startedAt"] } } },
          { $group: { _id: null, avgMs: { $avg: "$ms" } } },
        ])
        .toArray(),
      runs
        .aggregate<{ _id: null; count: number }>([
          { $match: { ...tenantFilter, createdAt: { $gte: now - DAY_MS } } },
          { $group: { _id: null, count: { $sum: 1 } } },
        ])
        .toArray(),
      runs
        .aggregate<{ _id: null; credits: number }>([
          { $match: { ...tenantFilter, createdAt: { $gte: now - DAY_MS } } },
          { $group: { _id: null, credits: { $sum: { $ifNull: ["$creditsCharged", 0] } } } },
        ])
        .toArray(),
      runs.countDocuments({ ...tenantFilter, attempt: { $gt: 1 } }),
      runs
        .find({ ...tenantFilter, error: { $type: "string", $ne: "" } }, {
          projection: { id: 1, agentId: 1, userId: 1, projectId: 1, kind: 1, error: 1, updatedAt: 1 },
        })
        .sort({ updatedAt: -1 })
        .limit(20)
        .toArray(),
      runs
        .aggregate<{
          _id: { userId: string; projectId: string }
          runs: number
          failed: number
          credits: number
          lastRunAt: number
        }>([
          { $match: tenantFilter },
          {
            $group: {
              _id: { userId: "$userId", projectId: "$projectId" },
              runs: { $sum: 1 },
              failed: { $sum: { $cond: [{ $eq: ["$status", "failed"] }, 1, 0] } },
              credits: { $sum: { $ifNull: ["$creditsCharged", 0] } },
              lastRunAt: { $max: "$createdAt" },
            },
          },
          { $sort: { runs: -1 } },
          { $limit: 20 },
        ])
        .toArray(),
      sweeps.find({}).sort({ startedAt: -1 }).limit(1).toArray(),
      agents.find({ ...tenantFilter, status: "active", nextRunAt: { $ne: null } }, { projection: { nextRunAt: 1 } })
        .sort({ nextRunAt: 1 })
        .limit(1)
        .toArray(),
    ])

  const agentCounts = Object.fromEntries(agentRows.map((row) => [row._id, row.count]))
  const runCounts = Object.fromEntries(runRows.map((row) => [row._id, row.count]))
  const statusCount = (status: AgentRunStatus) => runCounts[status] ?? 0
  const sweep = lastSweep[0]
  const pausedAgents = agentCounts.paused ?? 0

  return {
    generatedAt: now,
    alerts: buildAgentAlerts({
      now,
      lastSweepAt: sweep?.startedAt ?? null,
      lastSweepError: sweep?.error ?? null,
      recentErrorCount: recentErrors.length,
      paused: pausedAgents,
    }),
    filter: { userId: input.userId ?? null, projectId: input.projectId ?? null },
    agents: {
      total: agentRows.reduce((sum, row) => sum + row.count, 0),
      active: agentCounts.active ?? 0,
      paused: agentCounts.paused ?? 0,
    },
    runs: {
      total: runRows.reduce((sum, row) => sum + row.count, 0),
      queued: statusCount("queued"),
      running: statusCount("running"),
      completed: statusCount("completed"),
      failed: statusCount("failed"),
      last24h: last24hRow[0]?.count ?? 0,
      retries,
      avgDurationMs: latencyRow[0]?.avgMs ?? null,
    },
    credits: {
      consumedTotal: runRows.reduce((sum, row) => sum + (row.credits ?? 0), 0),
      consumedLast24h: creditsRow[0]?.credits ?? 0,
    },
    scheduler: {
      lastSweepAt: sweep?.startedAt ?? null,
      lastSweepFinishedAt: sweep?.finishedAt ?? null,
      lastSweepError: sweep?.error ?? null,
      lastSweepEnqueued: sweep?.enqueued ?? 0,
      lastSweepProcessed: sweep?.processed ?? 0,
      lastSweepCompleted: sweep?.completed ?? 0,
      lastSweepFailed: sweep?.failed ?? 0,
      nextRunAt: nextRun[0]?.nextRunAt ?? null,
    },
    recentErrors: recentErrors.map((run) => ({
      id: run.id,
      agentId: run.agentId,
      userId: run.userId,
      projectId: run.projectId,
      kind: run.kind,
      error: String(run.error).slice(0, 400),
      at: run.updatedAt ?? 0,
    })),
    tenants: tenantRows.map((row) => ({
      userId: row._id.userId,
      projectId: row._id.projectId,
      runs: row.runs,
      failed: row.failed,
      credits: row.credits,
      lastRunAt: row.lastRunAt,
    })),
  }
}
