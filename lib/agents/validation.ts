import type {
  AgentFindingCategory,
  AgentFindingStatus,
  AgentTaskStatus,
} from "@/lib/types/autonomous-agents"

export const AGENT_FINDING_STATUSES: readonly AgentFindingStatus[] = [
  "open",
  "new",
  "investigating",
  "confirmed",
  "proposed",
  "awaiting_approval",
  "in_progress",
  "resolved",
  "dismissed",
  "expired",
]

export const AGENT_FINDING_CATEGORIES: readonly AgentFindingCategory[] = [
  "opportunity",
  "technical",
  "seo",
  "conversion",
  "marketing",
  "competitor",
  "revenue_risk",
  "performance",
  "operational",
  "launch_blocker",
]

export const AGENT_TASK_STATUSES: readonly AgentTaskStatus[] = [
  "proposed",
  "awaiting_approval",
  "approved",
  "in_progress",
  "blocked",
  "completed",
  "rejected",
  "cancelled",
  "failed",
  "expired",
]

export function isAgentFindingStatus(value: unknown): value is AgentFindingStatus {
  return typeof value === "string" && (AGENT_FINDING_STATUSES as readonly string[]).includes(value)
}

export function isAgentFindingCategory(value: unknown): value is AgentFindingCategory {
  return typeof value === "string" && (AGENT_FINDING_CATEGORIES as readonly string[]).includes(value)
}

export function isAgentTaskStatus(value: unknown): value is AgentTaskStatus {
  return typeof value === "string" && (AGENT_TASK_STATUSES as readonly string[]).includes(value)
}
