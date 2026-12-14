import type {
  AutonomousAgentKind,
  AutonomousAgentSchedule,
  AutonomousAgentStatus,
  AgentEventType,
  AgentRunSource,
  AgentRunStatus,
} from "@/lib/types/autonomous-agents"

export const AGENT_BOT_ICON_URL =
  "https://www.image2url.com/r2/default/images/1797219764708-49368c6a-96d9-4de5-bca3-80b88151f740.png"

export const AGENT_KINDS: readonly AutonomousAgentKind[] = ["start", "scout", "optimize", "watch", "brief"]
export const AGENT_SCHEDULES: readonly AutonomousAgentSchedule[] = ["manual", "hourly", "daily", "weekly", "custom"]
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
  watch: "Watch",
  brief: "Brief",
}

export const AGENT_KIND_DESCRIPTIONS: Record<AutonomousAgentKind, string> = {
  start: "Get a stalled business ready to launch. Finds blockers and the smallest next step.",
  scout: "Find market, competitor and customer opportunities with evidence.",
  optimize: "Find the highest-impact conversion, SEO and operational fixes.",
  watch: "Watch for changes that need you: a drop, a break, a stalled step or a new risk.",
  brief: "Write a short, prioritized brief of where the business stands and what matters now.",
}

export const AGENT_SCHEDULE_LABELS: Record<AutonomousAgentSchedule, string> = {
  manual: "Only when I run it",
  hourly: "Every hour",
  daily: "Every day",
  weekly: "Every week",
  custom: "Custom interval",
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
  watch:
    "Watch this business for changes that need me: a drop in traffic, a broken page, a failed connection, a stalled step or a new risk. Report only what changed and why it matters.",
  brief:
    "Write me a short, prioritized brief of where this business stands, what changed since the last report, and the three things that matter most right now.",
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

const SCHEDULE_MS: Record<Exclude<AutonomousAgentSchedule, "manual" | "custom">, number> = {
  hourly: 60 * 60 * 1000,
  daily: 24 * 60 * 60 * 1000,
  weekly: 7 * 24 * 60 * 60 * 1000,
}

export const MIN_INTERVAL_HOURS = 1
export const MAX_INTERVAL_HOURS = 168

/** A custom interval is a whole number of hours between 1 and 168. */
export function normalizeIntervalHours(value: unknown): number | null {
  const numeric = typeof value === "string" ? Number(value) : value
  if (typeof numeric !== "number" || !Number.isFinite(numeric)) return null
  const rounded = Math.round(numeric)
  if (rounded < MIN_INTERVAL_HOURS || rounded > MAX_INTERVAL_HOURS) return null
  return rounded
}

/** Next due time for a recurring schedule. Manual agents are never due. */
export function nextRunAtFor(
  schedule: AutonomousAgentSchedule,
  from = Date.now(),
  intervalHours?: number,
): number | null {
  if (schedule === "manual") return null
  if (schedule === "custom") {
    const hours = normalizeIntervalHours(intervalHours) ?? 24
    return from + hours * 60 * 60 * 1000
  }
  return from + SCHEDULE_MS[schedule]
}

export function scheduleLabel(schedule: AutonomousAgentSchedule, intervalHours?: number): string {
  if (schedule !== "custom") return AGENT_SCHEDULE_LABELS[schedule]
  const hours = normalizeIntervalHours(intervalHours) ?? 24
  if (hours === 1) return "Every hour"
  if (hours % 24 === 0) {
    const days = hours / 24
    return `Every ${days} day${days === 1 ? "" : "s"}`
  }
  return `Every ${hours} hours`
}

export function isRecurring(schedule: AutonomousAgentSchedule): boolean {
  return schedule !== "manual"
}

const RUNS_PER_MONTH = 30

/** How many runs a schedule implies in a 30-day month. An estimate, not a
 * promise: the scheduler's floor and the credit balance still decide. */
export function runsPerMonth(schedule: AutonomousAgentSchedule, intervalHours?: number): number {
  if (schedule === "manual") return 0
  if (schedule === "hourly") return 24 * RUNS_PER_MONTH
  if (schedule === "daily") return RUNS_PER_MONTH
  if (schedule === "weekly") return Math.round(RUNS_PER_MONTH / 7)
  const hours = normalizeIntervalHours(intervalHours) ?? 24
  return Math.floor((24 * RUNS_PER_MONTH) / hours)
}

export function monthlyCostEstimate(
  schedule: AutonomousAgentSchedule,
  runCost: number,
  intervalHours?: number,
): number {
  return runsPerMonth(schedule, intervalHours) * Math.max(0, Math.round(runCost))
}

export const AGENT_EVENT_LABELS: Record<AgentEventType, string> = {
  deployment_completed: "a deployment finished",
  seo_audit_completed: "an SEO audit finished",
  analytics_period_ready: "a new analytics period is ready",
  conversion_threshold_crossed: "a conversion threshold was crossed",
  site_unavailable: "the site was unavailable",
  business_connection_lost: "the business connection was lost",
  task_completed: "a task was completed",
  competitor_intelligence_available: "competitor intelligence is available",
}

/** Why a run happened, in the founder's words. */
export function describeRunTrigger(source: AgentRunSource | undefined, trigger?: string | null): string {
  if (source === "schedule") return "its schedule"
  if (source === "event") {
    const label = trigger ? (AGENT_EVENT_LABELS as Record<string, string>)[trigger] : undefined
    return label ? `an event: ${label}` : "a business event"
  }
  return "a manual run"
}
