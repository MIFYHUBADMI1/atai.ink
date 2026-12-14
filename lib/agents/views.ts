import type {
  AgentActivityKind,
  AgentBudget,
  AgentExecutionTrace,
  AgentReport,
  AgentRunDoc,
  AgentRunSource,
  AgentRunStatus,
  AutonomousAgentDoc,
  AutonomousAgentKind,
  AutonomousAgentSchedule,
  AutonomousAgentStatus,
} from "@/lib/types/autonomous-agents"
import type { AgentFindingView } from "./findings"
import type { AgentTaskView } from "./tasks"
import { AGENT_ROLES } from "./registry"

export type { AgentFindingView } from "./findings"
export type { AgentTaskView } from "./tasks"

export interface AgentRunView {
  id: string
  status: AgentRunStatus
  source: AgentRunSource
  attempt: number
  createdAt: number
  startedAt: number | null
  completedAt: number | null
  report: AgentReport | null
  engine: string | null
  error: string | null
  trace: AgentExecutionTrace | null
  findingIds: string[]
  snapshotId: string | null
  creditsCharged: number
  eventId: string | null
  trigger: string | null
}

export interface AgentView {
  id: string
  kind: AutonomousAgentKind
  name: string
  objective: string
  purpose: string
  responsibilities: string[]
  cannotDo: string[]
  projectId: string
  businessId: string | null
  projectName: string
  connectedBusiness: boolean
  schedule: AutonomousAgentSchedule
  intervalHours: number | null
  notifyByEmail: boolean
  status: AutonomousAgentStatus
  pausedReason: "credits" | "plan" | "operator" | "manual" | null
  budget: AgentBudget | null
  nextRunAt: number | null
  lastRunAt: number | null
  lastError: string | null
  createdAt: number
  updatedAt: number
  latestRun: AgentRunView | null
}

export interface AgentProjectOption {
  id: string
  name: string
  state: string
  connectedBusiness: boolean
  businessId: string | null
}

export interface AgentReportSummary {
  runId: string
  agentId: string
  agentName: string
  kind: AutonomousAgentKind
  projectId: string
  projectName: string
  businessId: string | null
  completedAt: number
  summary: string
  findings: number
  actions: number
  source: AgentRunSource
}

export interface AgentReportsData {
  reports: AgentReportSummary[]
  enabled: boolean
  planDenied: string | null
}

export interface AgentReportShareView {
  url: string
  createdAt: number
  expiresAt: number
}

export interface AgentActivityView {
  id: string
  projectId: string
  businessId: string | null
  agentId: string | null
  kind: AgentActivityKind
  title: string
  detail: string | null
  href: string | null
  at: number
}

export interface AgentTeamStats {
  agentCount: number
  activeCount: number
  pausedCount: number
  workingCount: number
  openFindings: number
  highFindings: number
  openTasks: number
  lastRunAt: number | null
}

export interface AgentSchedulerHealth {
  lastSweepAt: number | null
  nextRunAt: number | null
  /** The sweep runs on the daily cron and opportunistically on page reads. */
  mode: "request"
}

export interface AgentBudgetView {
  runsToday: number
  maxRuns: number
  creditsToday: number
  maxCredits: number
}

export interface AgentsPageData {
  agents: AgentView[]
  projects: AgentProjectOption[]
  findings: AgentFindingView[]
  tasks: AgentTaskView[]
  activity: AgentActivityView[]
  stats: AgentTeamStats
  scheduler: AgentSchedulerHealth
  cost: number
  enabled: boolean
  /** Set when the account's plan no longer includes autonomous agents. */
  planDenied: string | null
  /** How many agents the account still holds. A count only — never the rows. */
  agentCount: number
}

export interface AgentDetailData {
  agent: AgentView
  runs: AgentRunView[]
  findings: AgentFindingView[]
  tasks: AgentTaskView[]
  budget: AgentBudgetView
  cost: number
  enabled: boolean
  planDenied: string | null
}

export function toRunView(doc: AgentRunDoc): AgentRunView {
  return {
    id: doc.id,
    status: doc.status,
    source: doc.source ?? "manual",
    attempt: doc.attempt,
    createdAt: doc.createdAt,
    startedAt: doc.startedAt ?? null,
    completedAt: doc.completedAt ?? null,
    report: doc.report ?? null,
    engine: doc.engine ?? null,
    error: doc.error ?? null,
    trace: doc.trace ?? null,
    findingIds: doc.findingIds ?? [],
    snapshotId: doc.snapshotId ?? null,
    creditsCharged: doc.creditsCharged ?? 0,
    eventId: doc.eventId ?? null,
    trigger: doc.trigger ?? null,
  }
}

export function toAgentView(
  doc: AutonomousAgentDoc,
  projectName: string,
  latestRun: AgentRunDoc | null,
): AgentView {
  const role = AGENT_ROLES[doc.kind]
  return {
    id: doc.id,
    kind: doc.kind,
    name: doc.name,
    objective: doc.objective,
    purpose: role.purpose,
    responsibilities: [...role.responsibilities],
    cannotDo: [...role.cannotDo],
    projectId: doc.projectId,
    businessId: doc.businessId ?? null,
    projectName,
    connectedBusiness: Boolean(doc.businessId),
    schedule: doc.schedule,
    intervalHours: doc.intervalHours ?? null,
    notifyByEmail: doc.notifyByEmail !== false,
    status: doc.status,
    pausedReason: doc.pausedReason ?? null,
    budget: doc.budget ?? null,
    nextRunAt: doc.nextRunAt,
    lastRunAt: doc.lastRunAt,
    lastError: doc.lastError,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
    latestRun: latestRun ? toRunView(latestRun) : null,
  }
}
