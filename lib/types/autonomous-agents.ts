import type { ObjectId } from "mongodb"

/**
 * An autonomous agent is a persistent, founder-owned worker attached to one
 * business. It runs on a schedule or on demand without a chat prompt, reads the
 * business through the co-founder's read tools, and writes a report. It never
 * builds, deploys, publishes, spends, or changes the business.
 */
export type AutonomousAgentKind = "start" | "scout" | "optimize" | "watch" | "brief"
export type AutonomousAgentSchedule = "manual" | "hourly" | "daily" | "weekly" | "custom"
export type AutonomousAgentStatus = "active" | "paused"

export type AgentRunSource = "manual" | "schedule" | "event"
export type AgentRunStatus = "queued" | "running" | "completed" | "failed" | "cancelled"

export type AgentFindingSeverity = "low" | "medium" | "high"
export type AgentActionKind = "do" | "review" | "ask"

export interface AgentReportFinding {
  title: string
  detail: string
  /** What the agent read that supports the finding. Never invented. */
  evidence?: string
  severity: AgentFindingSeverity
}

export interface AgentReportAction {
  title: string
  detail: string
  kind: AgentActionKind
}

export interface AgentReport {
  summary: string
  findings: AgentReportFinding[]
  actions: AgentReportAction[]
  generatedAt: number
  /** The model that produced the report. */
  engine?: string
  /** Set when the model answered but the reply was not usable JSON. */
  raw?: string
  /** False means the founder is reading the model's raw reply, not a parsed report. */
  parsed: boolean
}

export interface AutonomousAgentDoc {
  _id: ObjectId
  id: string
  userId: string
  projectId: string
  /** Present when the target is a connected business's anchor project. */
  businessId?: string
  kind: AutonomousAgentKind
  name: string
  objective: string
  schedule: AutonomousAgentSchedule
  /** Hours between runs for `custom`; ignored for every other schedule. */
  intervalHours?: number
  /** Email the owner when a scheduled run completes. Missing means on. */
  notifyByEmail?: boolean
  status: AutonomousAgentStatus
  nextRunAt: number | null
  lastRunAt: number | null
  lastError: string | null
  /** The single run currently holding this agent, or null. A unique partial
   * index on `active: true` makes "one active run per agent" a database fact. */
  activeRunId?: string | null
  /** Optional per-agent spend guard. Missing means the platform default. */
  budget?: AgentBudget
  /** Why the agent is paused. Absent on a founder-paused agent. */
  pausedReason?: "credits" | "plan" | "operator" | "manual"
  createdAt: number
  updatedAt: number
}

/** A per-agent guard against runaway autonomous spend. */
export interface AgentBudget {
  /** Runs allowed per rolling 24h. Missing means the platform default. */
  maxRunsPerDay?: number
  /** Credits allowed per rolling 24h. Missing means the platform default. */
  maxCreditsPerDay?: number
}

export interface AgentRunDoc {
  _id: ObjectId
  id: string
  agentId: string
  userId: string
  projectId: string
  businessId?: string
  kind: AutonomousAgentKind
  objective: string
  status: AgentRunStatus
  /** How the run was started. Missing on rows written before sources existed. */
  source?: AgentRunSource
  attempt: number
  maxAttempts: number
  leaseUntil?: number
  nextAttemptAt: number
  /** True while this run holds the agent's single active slot. A unique partial
   * index on `active: true` makes concurrent manual runs impossible. */
  active?: boolean
  /** Ledger key for the one charge this run owns. */
  chargeKey?: string
  charge?: { subscriptionConsumed: number; permanentConsumed: number }
  report?: AgentReport
  engine?: string
  error?: string
  startedAt?: number
  completedAt?: number
  /** The metric snapshot captured for this run, when one was taken. */
  snapshotId?: string
  /** Shared findings this run created or refreshed. */
  findingIds?: string[]
  /** The event that triggered this run, when it was event-driven. */
  eventId?: string
  /** Human-readable trigger, e.g. `deployment_completed`, so a report or a
   * failure email can say why the run happened. */
  trigger?: string
  /** Credits actually charged for this run. */
  creditsCharged?: number
  /** A bounded, secret-free record of what the agent read. */
  trace?: AgentExecutionTrace
  createdAt: number
  updatedAt: number
}

/** One tool call the agent made, without provider secrets or full payloads. */
export interface AgentTraceStep {
  name: string
  at: number
  ok: boolean
  /** A short, safe summary of the result (never a raw provider response). */
  summary?: string
}

export interface AgentExecutionTrace {
  engine: string
  startedAt: number
  completedAt: number
  steps: AgentTraceStep[]
  toolCalls: number
  /** Provider token usage when the SDK reported it. */
  usage?: { inputTokens?: number; outputTokens?: number; totalTokens?: number }
  creditsCharged: number
}

/**
 * A read-only public link to one completed report. The token is never stored in
 * plaintext: `tokenHash` finds the row and `tokenCipher` lets the owner copy the
 * link again without the database handing anyone a working URL.
 */
export interface AgentReportShareDoc {
  _id: ObjectId
  id: string
  tokenHash: string
  tokenCipher: string
  userId: string
  agentId: string
  runId: string
  createdAt: number
  expiresAt: number
  revokedAt?: number
}

// ─── Shared business intelligence ───────────────────────────────────────────

export type AgentFindingCategory =
  | "opportunity"
  | "technical"
  | "seo"
  | "conversion"
  | "marketing"
  | "competitor"
  | "revenue_risk"
  | "performance"
  | "operational"
  | "launch_blocker"

export type AgentFindingStatus =
  | "open"
  | "new"
  | "investigating"
  | "confirmed"
  | "proposed"
  | "awaiting_approval"
  | "in_progress"
  | "resolved"
  | "dismissed"
  | "expired"

/** How much the founder can trust a finding. `measured` comes from a numeric
 * snapshot, `sourced` cites a URL, `inferred` is model analysis of real data,
 * and `hypothesis` is an idea the agent could not ground. */
export type AgentFindingConfidence = "measured" | "sourced" | "inferred" | "hypothesis"

export interface AgentFindingEvidence {
  /** The system the value came from: analytics, seo, assessment, growth,
   * market_research, site, plan, report. */
  source: string
  label: string
  value?: string
  url?: string
  observedAt?: number
}

export interface AgentFindingDoc {
  _id: ObjectId
  id: string
  userId: string
  projectId: string
  businessId?: string
  /** Normalized title — the dedupe identity within one business. */
  key: string
  title: string
  detail: string
  category: AgentFindingCategory
  severity: AgentFindingSeverity
  confidence: AgentFindingConfidence
  evidence: AgentFindingEvidence[]
  sourceAgentId: string
  sourceAgentKind: AutonomousAgentKind
  sourceRunId: string
  status: AgentFindingStatus
  firstSeenAt: number
  lastSeenAt: number
  lastVerifiedAt: number
  resolvedAt?: number | null
  relatedFindingIds?: string[]
  relatedTaskIds?: string[]
  resolution?: string | null
  createdAt: number
  updatedAt: number
}

/** A numeric business reading captured once per run so change detection can
 * compare numbers, not model prose. */
export interface AgentMetricSnapshotDoc {
  _id: ObjectId
  id: string
  userId: string
  projectId: string
  businessId?: string
  runId: string
  agentId: string
  capturedAt: number
  windowDays: number
  /** Null means the metric was not measurable in this window. */
  metrics: Record<string, number | null>
  /** Which system each metric came from. */
  sources: Record<string, string>
  createdAt: number
}

/** Persistent, bounded business memory shared by every agent on a business. */
export interface AgentMemoryDoc {
  _id: ObjectId
  id: string
  userId: string
  projectId: string
  businessId?: string
  description?: string
  goals: string[]
  targetAudience?: string
  products: string[]
  priorities: string[]
  decisions: { at: number; text: string; source: string }[]
  constraints: string[]
  milestones: { at: number; text: string }[]
  createdAt: number
  updatedAt: number
}

export type AgentTaskStatus =
  | "proposed"
  | "awaiting_approval"
  | "approved"
  | "in_progress"
  | "blocked"
  | "completed"
  | "failed"
  | "cancelled"
  | "rejected"
  | "expired"

export type AgentTaskRisk = "low" | "medium" | "high"
export type AgentTaskKind = "growth_task" | "seo_audit" | "content_draft" | "manual"

export interface AgentTaskDoc {
  _id: ObjectId
  id: string
  userId: string
  projectId: string
  businessId?: string
  title: string
  detail: string
  kind: AgentTaskKind
  risk: AgentTaskRisk
  requiresApproval: boolean
  status: AgentTaskStatus
  priority: "low" | "medium" | "high"
  expectedOutcome?: string
  assignedTo: "agent" | "cofounder" | "owner"
  sourceAgentId: string
  sourceAgentKind: AutonomousAgentKind
  sourceRunId?: string
  findingIds: string[]
  dedupeKey: string
  approval?: {
    requestedAt: number
    decidedAt?: number
    decidedBy?: string
    expiresAt?: number
    note?: string
  }
  execution?: {
    startedAt?: number
    completedAt?: number
    status: "idle" | "running" | "completed" | "failed"
    result?: string
    error?: string
    idempotencyKey: string
  }
  createdAt: number
  updatedAt: number
  completedAt?: number
}

export type AgentActivityKind =
  | "run_completed"
  | "run_failed"
  | "finding_created"
  | "finding_resolved"
  | "task_proposed"
  | "task_approved"
  | "task_rejected"
  | "task_executed"
  | "task_failed"
  | "snapshot_captured"
  | "event_triggered"
  | "agent_paused"

export interface AgentActivityDoc {
  _id: ObjectId
  id: string
  userId: string
  projectId: string
  businessId?: string
  agentId?: string
  kind: AgentActivityKind
  title: string
  detail?: string
  href?: string
  at: number
  /** TTL index — activity is a recent feed, not a permanent archive. */
  expiresAt: number
}

export type AgentEventType =
  | "deployment_completed"
  | "seo_audit_completed"
  | "analytics_period_ready"
  | "conversion_threshold_crossed"
  | "site_unavailable"
  | "business_connection_lost"
  | "task_completed"
  | "competitor_intelligence_available"

export interface AgentEventDoc {
  _id: ObjectId
  id: string
  userId: string
  projectId: string
  businessId?: string
  type: AgentEventType
  dedupeKey: string
  payload: Record<string, unknown>
  status: "pending" | "dispatched" | "skipped"
  createdAt: number
  dispatchedAt?: number
  expiresAt: number
}

/** One record per sweep so the UI can state when the scheduler actually ran. */
export interface AgentSweepRecordDoc {
  _id: ObjectId
  id: string
  startedAt: number
  finishedAt?: number
  enqueued: number
  paused: number
  processed: number
  completed: number
  failed: number
  eventsDispatched: number
  error?: string
  /** TTL index — sweeps are a short operational record. */
  expiresAt: number
}
