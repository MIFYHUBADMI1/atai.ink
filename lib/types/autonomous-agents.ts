import type { ObjectId } from "mongodb"

/**
 * An autonomous agent is a persistent, founder-owned worker attached to one
 * business. It runs on a schedule or on demand without a chat prompt, reads the
 * business through the co-founder's read tools, and writes a report. It never
 * builds, deploys, publishes, spends, or changes the business.
 */
export type AutonomousAgentKind = "start" | "scout" | "optimize"
export type AutonomousAgentSchedule = "manual" | "daily" | "weekly"
export type AutonomousAgentStatus = "active" | "paused"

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
  status: AutonomousAgentStatus
  nextRunAt: number | null
  lastRunAt: number | null
  lastError: string | null
  createdAt: number
  updatedAt: number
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
  attempt: number
  maxAttempts: number
  leaseUntil?: number
  nextAttemptAt: number
  /** Ledger key for the one charge this run owns. */
  chargeKey?: string
  charge?: { subscriptionConsumed: number; permanentConsumed: number }
  report?: AgentReport
  engine?: string
  error?: string
  startedAt?: number
  completedAt?: number
  createdAt: number
  updatedAt: number
}
