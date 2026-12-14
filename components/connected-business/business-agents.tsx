"use client"

import { useState } from "react"
import Link from "next/link"
import {
  Activity,
  Bot,
  CheckCircle2,
  ClipboardList,
  Lightbulb,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  ShieldAlert,
  X,
} from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { CreateAgentDialog } from "@/components/agents/agents-workspace"
import { Chip, EmptyPanel, SectionCard, StatTile } from "@/components/connected-business/page-ui"
import { jsonFetcher, patchJson, postJson, type ApiError } from "@/lib/client/api"
import { formatNumber, relativeTime } from "@/lib/client/format"
import { AGENT_KIND_LABELS, scheduleLabel } from "@/lib/agents/labels"
import { findingCofounderHref } from "@/lib/agents/finding-links"
import type {
  AgentActivityView,
  AgentFindingView,
  AgentRunView,
  AgentSchedulerHealth,
  AgentTaskView,
  AgentTeamStats,
  AgentView,
  AgentsPageData,
} from "@/lib/agents/views"

type BusinessAgentsData = AgentsPageData & { canManage: boolean }

const SEVERITY_TONE = { high: "danger", medium: "warning", low: "muted" } as const

function errorMessage(error: unknown, fallback: string): string {
  return (error as ApiError)?.message || fallback
}

export function BusinessAgentsPanel({
  businessId,
  initial,
}: {
  businessId: string
  initial: BusinessAgentsData
}) {
  const [agents, setAgents] = useState<AgentView[]>(initial.agents)
  const [findings, setFindings] = useState<AgentFindingView[]>(initial.findings)
  const [tasks, setTasks] = useState<AgentTaskView[]>(initial.tasks)
  const [activity, setActivity] = useState<AgentActivityView[]>(initial.activity)
  const [stats, setStats] = useState<AgentTeamStats>(initial.stats)
  const [scheduler, setScheduler] = useState<AgentSchedulerHealth>(initial.scheduler)
  const [busy, setBusy] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [createOpen, setCreateOpen] = useState(false)

  const canManage = initial.canManage && !initial.planDenied

  async function refresh() {
    setRefreshing(true)
    try {
      const data = await jsonFetcher<BusinessAgentsData>(`/api/businesses/${businessId}/agents`)
      setAgents(data.agents)
      setFindings(data.findings)
      setTasks(data.tasks)
      setActivity(data.activity)
      setStats(data.stats)
      setScheduler(data.scheduler)
    } catch (error) {
      toast.error(errorMessage(error, "Could not refresh the team."))
    } finally {
      setRefreshing(false)
    }
  }

  async function runAgent(agent: AgentView) {
    setBusy(`run:${agent.id}`)
    try {
      await postJson<AgentRunView>(`/api/agents/${agent.id}/run`)
      toast.success("Run queued. Its report will appear shortly.")
      await refresh()
    } catch (error) {
      toast.error(errorMessage(error, "Could not start the agent."))
    } finally {
      setBusy(null)
    }
  }

  async function toggleAgent(agent: AgentView) {
    setBusy(`toggle:${agent.id}`)
    try {
      await patchJson<AgentView>(`/api/agents/${agent.id}`, {
        status: agent.status === "active" ? "paused" : "active",
      })
      await refresh()
    } catch (error) {
      toast.error(errorMessage(error, "Could not update the agent."))
    } finally {
      setBusy(null)
    }
  }

  async function setFindingStatus(finding: AgentFindingView, status: "resolved" | "dismissed") {
    setBusy(`finding:${finding.id}`)
    try {
      await patchJson<AgentFindingView>(`/api/agents/findings/${finding.id}`, { status })
      await refresh()
    } catch (error) {
      toast.error(errorMessage(error, "Could not update the finding."))
    } finally {
      setBusy(null)
    }
  }

  async function createTask(finding: AgentFindingView) {
    setBusy(`task-from:${finding.id}`)
    try {
      await postJson<AgentTaskView>("/api/agents/tasks", { findingId: finding.id })
      toast.success("Task proposed.")
      await refresh()
    } catch (error) {
      toast.error(errorMessage(error, "Could not create a task."))
    } finally {
      setBusy(null)
    }
  }

  async function decideTask(task: AgentTaskView, action: "approve" | "reject" | "execute" | "complete" | "cancel") {
    setBusy(`task:${task.id}`)
    try {
      await patchJson<AgentTaskView>(`/api/agents/tasks/${task.id}`, { action })
      await refresh()
    } catch (error) {
      toast.error(errorMessage(error, "Could not update the task."))
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile
          icon={Bot}
          label="Agents"
          value={`${stats.activeCount}/${stats.agentCount}`}
          hint="active / total"
          tone="primary"
        />
        <StatTile icon={Activity} label="Working now" value={stats.workingCount} hint="runs in flight" tone="warning" />
        <StatTile
          icon={Lightbulb}
          label="Open findings"
          value={stats.openFindings}
          hint={`${stats.highFindings} high severity`}
          tone={stats.highFindings > 0 ? "danger" : "success"}
        />
        <StatTile icon={ClipboardList} label="Open tasks" value={stats.openTasks} hint="need a decision" tone="muted" />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-muted/20 px-3.5 py-2.5 text-xs text-muted-foreground">
        <span>
          Last sweep {scheduler.lastSweepAt ? relativeTime(scheduler.lastSweepAt) : "not yet"} · Next scheduled run{" "}
          {scheduler.nextRunAt ? relativeTime(scheduler.nextRunAt) : "none queued"}
          {initial.planDenied ? " · plan does not include agent runs" : ""}
        </span>
        <Button size="sm" variant="outline" onClick={() => void refresh()} disabled={refreshing}>
          {refreshing ? <Loader2 className="mr-2 size-3.5 animate-spin" /> : <RefreshCw className="mr-2 size-3.5" />}
          Refresh
        </Button>
      </div>

      {!initial.canManage ? (
        <p className="rounded-xl border border-border bg-muted/20 px-3.5 py-2.5 text-xs leading-5 text-muted-foreground">
          Only the business owner can run or approve the team&apos;s work. You are seeing the team read-only.
        </p>
      ) : null}

      <SectionCard
        icon={Bot}
        title="Agent team"
        description="Each agent reads this business on its own schedule and shares what it finds."
        actions={
          canManage ? (
            <Button size="sm" onClick={() => setCreateOpen(true)}>
              Start an agent
            </Button>
          ) : undefined
        }
      >
        {agents.length === 0 ? (
          <EmptyPanel
            headingLevel="h2"
            icon={Bot}
            title="No agents yet"
            description={
              canManage
                ? "Start a Start, Scout, Optimize, Watch or Brief agent. It reads this business on a schedule and reports what it found."
                : "The business owner can start the agent team. You can read what it finds here."
            }
          />
        ) : (
          <div className="flex flex-col divide-y divide-border">
            {agents.map((agent) => (
              <div key={agent.id} className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-foreground">{agent.name}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {AGENT_KIND_LABELS[agent.kind]} · {scheduleLabel(agent.schedule, agent.intervalHours ?? undefined)}
                      {agent.lastRunAt ? ` · last run ${relativeTime(agent.lastRunAt)}` : ""}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                    <Chip tone={agent.status === "active" ? "success" : "muted"}>{agent.status}</Chip>
                    {agent.latestRun ? <Chip tone="muted">{agent.latestRun.status.replace(/_/g, " ")}</Chip> : null}
                  </div>
                </div>
                {agent.latestRun?.report?.summary ? (
                  <p className="line-clamp-2 text-xs leading-5 text-muted-foreground">{agent.latestRun.report.summary}</p>
                ) : null}
                {canManage ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      size="sm"
                      onClick={() => void runAgent(agent)}
                      disabled={busy === `run:${agent.id}`}
                    >
                      {busy === `run:${agent.id}` ? (
                        <Loader2 className="mr-1.5 size-3.5 animate-spin" />
                      ) : (
                        <Play className="mr-1.5 size-3.5" />
                      )}
                      Run now
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => void toggleAgent(agent)}
                      disabled={busy === `toggle:${agent.id}`}
                    >
                      {agent.status === "active" ? (
                        <Pause className="mr-1.5 size-3.5" />
                      ) : (
                        <Play className="mr-1.5 size-3.5" />
                      )}
                      {agent.status === "active" ? "Pause" : "Resume"}
                    </Button>
                    <Link
                      href={`/agents/${agent.id}`}
                      className="inline-flex items-center rounded-md px-2.5 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                    >
                      Open runs
                    </Link>
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </SectionCard>

      <SectionCard
        icon={Lightbulb}
        title="Shared findings"
        description="What the team found, with the evidence it saw. Resolve what is handled, or turn a finding into a task."
      >
        {findings.length === 0 ? (
          <EmptyPanel headingLevel="h2" icon={Lightbulb} title="No open findings" description="A finished run writes its findings here." />
        ) : (
          <div className="flex flex-col divide-y divide-border">
            {findings.map((finding) => (
              <div key={finding.id} className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-foreground">{finding.title}</p>
                    <p className="mt-0.5 text-xs leading-5 text-muted-foreground">{finding.detail}</p>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                    <Chip tone={SEVERITY_TONE[finding.severity]}>{finding.severity}</Chip>
                    <Chip tone="muted">{finding.confidence}</Chip>
                  </div>
                </div>
                {canManage ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <Button size="sm" variant="outline" onClick={() => void createTask(finding)} disabled={busy === `task-from:${finding.id}`}>
                      {busy === `task-from:${finding.id}` ? <Loader2 className="mr-1.5 size-3.5 animate-spin" /> : <ClipboardList className="mr-1.5 size-3.5" />}
                      Propose task
                    </Button>
                    <Link
                      href={findingCofounderHref(finding, { businessId })}
                      className="inline-flex items-center rounded-md px-2.5 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                    >
                      Ask co-founder
                    </Link>
                    <Button size="sm" variant="ghost" onClick={() => void setFindingStatus(finding, "resolved")} disabled={busy === `finding:${finding.id}`}>
                      <CheckCircle2 className="mr-1.5 size-3.5" /> Resolve
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => void setFindingStatus(finding, "dismissed")} disabled={busy === `finding:${finding.id}`}>
                      <X className="mr-1.5 size-3.5" /> Dismiss
                    </Button>
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </SectionCard>

      <SectionCard
        icon={ClipboardList}
        title="Task queue"
        description="Proposed work waits for approval. Nothing that spends credits or changes the site runs without the owner."
      >
        {tasks.length === 0 ? (
          <EmptyPanel headingLevel="h2" icon={ClipboardList} title="No open tasks" description="A Brief run proposes tasks here." />
        ) : (
          <div className="flex flex-col divide-y divide-border">
            {tasks.map((task) => {
              const awaiting = task.status === "proposed" || task.status === "awaiting_approval"
              return (
                <div key={task.id} className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-foreground">{task.title}</p>
                      <p className="mt-0.5 text-xs leading-5 text-muted-foreground">{task.detail}</p>
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                      <Chip tone={SEVERITY_TONE[task.risk]}>{task.risk} risk</Chip>
                      <Chip tone={awaiting ? "warning" : "primary"}>{task.status.replace(/_/g, " ")}</Chip>
                    </div>
                  </div>
                  {canManage ? (
                    <div className="flex flex-wrap items-center gap-2">
                      {awaiting ? (
                        <>
                          <Button size="sm" onClick={() => void decideTask(task, "approve")} disabled={busy === `task:${task.id}`}>
                            <CheckCircle2 className="mr-1.5 size-3.5" /> Approve
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => void decideTask(task, "reject")} disabled={busy === `task:${task.id}`}>
                            Reject
                          </Button>
                        </>
                      ) : null}
                      {task.status === "approved" ? (
                        <>
                          {task.kind === "growth_task" ? (
                            <Button size="sm" onClick={() => void decideTask(task, "execute")} disabled={busy === `task:${task.id}`}>
                              Execute
                            </Button>
                          ) : null}
                          <Button size="sm" variant="outline" onClick={() => void decideTask(task, "complete")} disabled={busy === `task:${task.id}`}>
                            Mark done
                          </Button>
                        </>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              )
            })}
          </div>
        )}
      </SectionCard>

      <SectionCard icon={ShieldAlert} title="Activity" description="What the team did, in order.">
        {activity.length === 0 ? (
          <EmptyPanel headingLevel="h2" icon={Activity} title="No activity yet" description="Runs, findings, approvals and pauses appear here." />
        ) : (
          <ol className="flex flex-col gap-2.5">
            {activity.slice(0, 12).map((item) => (
              <li key={item.id} className="flex items-start gap-2.5 text-sm">
                <span className="mt-1 size-1.5 shrink-0 rounded-full bg-primary/60" />
                <div className="min-w-0">
                  <p className="text-foreground">{item.title}</p>
                  {item.detail ? <p className="text-xs leading-5 text-muted-foreground">{item.detail}</p> : null}
                  <p className="text-[11px] text-muted-foreground">{relativeTime(item.at)}</p>
                </div>
              </li>
            ))}
          </ol>
        )}
      </SectionCard>

      <p className="text-xs leading-5 text-muted-foreground">
        A run costs {formatNumber(initial.cost)} credits and is refunded if it fails. A short balance pauses the agent and
        says why.
      </p>

      {canManage ? (
        <CreateAgentDialog
          open={createOpen}
          onOpenChange={setCreateOpen}
          projects={[]}
          fixedProjectName={initial.projects[0]?.name ?? "this business"}
          endpoint={`/api/businesses/${businessId}/agents`}
          cost={initial.cost}
          onCreated={(agent) => setAgents((current) => [...current, agent])}
        />
      ) : null}
    </div>
  )
}
