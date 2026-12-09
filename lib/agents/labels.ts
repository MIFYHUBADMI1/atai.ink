import type {
  AutonomousAgentKind,
  AutonomousAgentSchedule,
  AutonomousAgentStatus,
  AgentRunStatus,
} from "@/lib/types/autonomous-agents"

export const AGENT_KINDS: readonly AutonomousAgentKind[] = ["start", "scout", "optimize"]
export const AGENT_SCHEDULES: readonly AutonomousAgentSchedule[] = ["manual", "daily", "weekly"]
export const AGENT_STATUSES: readonly AutonomousAgentStatus[] = ["active", "paused"]
export const AGENT_RUN_STATUSES: readonly AgentRunStatus[] = [
  "queued",
  "running",
  "completed",
  "failed",
  "cancelled",
]

export const AGENT_KIND_LABELS: Record<AutonomousAgentKind, string> = {
  start: "Start",
  scout: "Scout",
  optimize: "Optimize",
}

export const AGENT_KIND_DESCRIPTIONS: Record<AutonomousAgentKind, string> = {
  start: "Get a stalled business ready to launch. Finds blockers and the smallest next step.",
  scout: "Find market, competitor and customer opportunities with evidence.",
  optimize: "Find the highest-impact conversion, SEO and operational fixes.",
}

export const AGENT_SCHEDULE_LABELS: Record<AutonomousAgentSchedule, string> = {
  manual: "Only when I run it",
  daily: "Every day",
  weekly: "Every week",
}

export const AGENT_STATUS_LABELS: Record<AutonomousAgentStatus, string> = {
  active: "Active",
  paused: "Paused",
}

export const AGENT_RUN_STATUS_LABELS: Record<AgentRunStatus, string> = {
  queued: "Queued",
  running: "Working",
  completed: "Complete",
  failed: "Failed",
  cancelled: "Cancelled",
}

export const AGENT_DEFAULT_OBJECTIVES: Record<AutonomousAgentKind, string> = {
  start:
    "Get this business ready to launch. Find what is missing, what is blocked, and the smallest next step that moves it forward.",
  scout:
    "Find the most promising market, competitor and customer opportunities for this business. Prefer evidence from the business's own data over generic advice.",
  optimize:
    "Find the highest-impact conversion, SEO and operational improvements for this business. Rank them by expected impact and effort.",
}

export function isAgentKind(value: unknown): value is AutonomousAgentKind {
  return typeof value === "string" && (AGENT_KINDS as readonly string[]).includes(value)
}

export function isAgentSchedule(value: unknown): value is AutonomousAgentSchedule {
  return typeof value === "string" && (AGENT_SCHEDULES as readonly string[]).includes(value)
}

export function isAgentStatus(value: unknown): value is AutonomousAgentStatus {
  return typeof value === "string" && (AGENT_STATUSES as readonly string[]).includes(value)
}

export function defaultAgentName(kind: AutonomousAgentKind, projectName: string): string {
  return `${AGENT_KIND_LABELS[kind]} agent · ${projectName}`
}

const SCHEDULE_MS: Record<Exclude<AutonomousAgentSchedule, "manual">, number> = {
  daily: 24 * 60 * 60 * 1000,
  weekly: 7 * 24 * 60 * 60 * 1000,
}

/** Next due time for a recurring schedule. Manual agents are never due. */
export function nextRunAtFor(schedule: AutonomousAgentSchedule, from = Date.now()): number | null {
  if (schedule === "manual") return null
  return from + SCHEDULE_MS[schedule]
}

export function isRecurring(schedule: AutonomousAgentSchedule): boolean {
  return schedule !== "manual"
}
