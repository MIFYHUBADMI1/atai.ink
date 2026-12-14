"use client"

import { useMemo } from "react"
import useSWR from "swr"

import { jsonFetcher, useSession } from "@/lib/client/api"
import type { AgentFindingView, AgentTaskView, AgentView } from "@/lib/agents/views"
import type { AgentRunSource } from "@/lib/types/autonomous-agents"

export interface AgentInboxFinding {
  id: string
  title: string
  severity: AgentFindingView["severity"]
  createdAt: number
}

export interface AgentInboxPaused {
  id: string
  name: string
  reason: string | null
  at: number
}

export interface AgentInboxFailure {
  runId: string
  agentId: string
  agentName: string
  projectName: string
  error: string
  completedAt: number
  source: AgentRunSource
  trigger: string | null
}

export interface AgentInboxTask {
  id: string
  title: string
  risk: AgentTaskView["risk"]
  status: string
  createdAt: number
}

const NO_FINDINGS: AgentInboxFinding[] = []
const NO_TASKS: AgentInboxTask[] = []
const NO_PAUSED: AgentInboxPaused[] = []
const NO_FAILURES: AgentInboxFailure[] = []

/** Open findings and tasks for the notification inbox. A plan that does not
 * include agents answers 402; the inbox simply has nothing extra to show. */
export function useAgentAlerts() {
  const { session } = useSession()
  const findings = useSWR<{ findings: AgentFindingView[] }>(
    session ? "/api/agents/findings?status=open&limit=20" : null,
    jsonFetcher,
    { revalidateOnFocus: true, dedupingInterval: 60_000 },
  )
  const tasks = useSWR<{ tasks: AgentTaskView[] }>(
    session ? "/api/agents/tasks?status=open&limit=20" : null,
    jsonFetcher,
    { revalidateOnFocus: true, dedupingInterval: 60_000 },
  )
  const agents = useSWR<{ agents: AgentView[] }>(
    session ? "/api/agents" : null,
    jsonFetcher,
    { revalidateOnFocus: true, dedupingInterval: 60_000 },
  )

  const findingItems = useMemo<AgentInboxFinding[]>(
    () =>
      findings.data?.findings.map((finding) => ({
        id: finding.id,
        title: finding.title,
        severity: finding.severity,
        createdAt: finding.lastSeenAt || finding.firstSeenAt,
      })) ?? NO_FINDINGS,
    [findings.data],
  )
  const taskItems = useMemo<AgentInboxTask[]>(
    () =>
      tasks.data?.tasks.map((task) => ({
        id: task.id,
        title: task.title,
        risk: task.risk,
        status: task.status,
        createdAt: task.createdAt,
      })) ?? NO_TASKS,
    [tasks.data],
  )

  const pausedItems = useMemo<AgentInboxPaused[]>(
    () =>
      agents.data?.agents
        .filter((agent) => agent.status === "paused")
        .map((agent) => ({
          id: agent.id,
          name: agent.name,
          reason: agent.lastError,
          at: agent.updatedAt,
        })) ?? NO_PAUSED,
    [agents.data],
  )

  const failureItems = useMemo<AgentInboxFailure[]>(
    () =>
      agents.data?.agents.flatMap((agent) => {
        const run = agent.latestRun
        if (!run || run.status !== "failed" || !run.error) return []
        return [
          {
            runId: run.id,
            agentId: agent.id,
            agentName: agent.name,
            projectName: agent.projectName,
            error: run.error,
            completedAt: run.completedAt ?? run.createdAt,
            source: run.source,
            trigger: run.trigger,
          },
        ]
      }) ?? NO_FAILURES,
    [agents.data],
  )

  return { findings: findingItems, tasks: taskItems, paused: pausedItems, failures: failureItems }
}
