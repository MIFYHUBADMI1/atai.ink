import type {
  AgentReport,
  AgentRunDoc,
  AgentRunStatus,
  AutonomousAgentDoc,
  AutonomousAgentKind,
  AutonomousAgentSchedule,
  AutonomousAgentStatus,
} from "@/lib/types/autonomous-agents"

export interface AgentRunView {
  id: string
  status: AgentRunStatus
  attempt: number
  createdAt: number
  startedAt: number | null
  completedAt: number | null
  report: AgentReport | null
  engine: string | null
  error: string | null
}

export interface AgentView {
  id: string
  kind: AutonomousAgentKind
  name: string
  objective: string
  projectId: string
  businessId: string | null
  projectName: string
  connectedBusiness: boolean
  schedule: AutonomousAgentSchedule
  status: AutonomousAgentStatus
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
}

export interface AgentsPageData {
  agents: AgentView[]
  projects: AgentProjectOption[]
  cost: number
  enabled: boolean
  /** Set when the account's plan no longer includes autonomous agents. */
  planDenied: string | null
}

export interface AgentDetailData {
  agent: AgentView
  runs: AgentRunView[]
  cost: number
  enabled: boolean
  planDenied: string | null
}

export function toRunView(doc: AgentRunDoc): AgentRunView {
  return {
    id: doc.id,
    status: doc.status,
    attempt: doc.attempt,
    createdAt: doc.createdAt,
    startedAt: doc.startedAt ?? null,
    completedAt: doc.completedAt ?? null,
    report: doc.report ?? null,
    engine: doc.engine ?? null,
    error: doc.error ?? null,
  }
}

export function toAgentView(
  doc: AutonomousAgentDoc,
  projectName: string,
  latestRun: AgentRunDoc | null,
): AgentView {
  return {
    id: doc.id,
    kind: doc.kind,
    name: doc.name,
    objective: doc.objective,
    projectId: doc.projectId,
    businessId: doc.businessId ?? null,
    projectName,
    connectedBusiness: Boolean(doc.businessId),
    schedule: doc.schedule,
    status: doc.status,
    nextRunAt: doc.nextRunAt,
    lastRunAt: doc.lastRunAt,
    lastError: doc.lastError,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
    latestRun: latestRun ? toRunView(latestRun) : null,
  }
}
