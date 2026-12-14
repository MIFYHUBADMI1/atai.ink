"use client"

import { useState } from "react"
import Link from "next/link"
import {
  Activity,
  CheckCircle2,
  ClipboardList,
  Eye,
  Lightbulb,
  ListChecks,
  Loader2,
  RefreshCw,
  ShieldAlert,
  X,
} from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Chip, EmptyPanel, SectionCard, StatTile } from "@/components/connected-business/page-ui"
import { jsonFetcher, patchJson, postJson, type ApiError } from "@/lib/client/api"
import { relativeTime } from "@/lib/client/format"
import { findingCofounderHref } from "@/lib/agents/finding-links"
import type {
  AgentActivityView,
  AgentFindingView,
  AgentSchedulerHealth,
  AgentTaskView,
  AgentTeamStats,
  AgentsPageData,
} from "@/lib/agents/views"
import type { AgentFindingCategory, AgentFindingStatus } from "@/lib/types/autonomous-agents"

const CATEGORY_LABELS: Record<AgentFindingCategory | "all", string> = {
  all: "All",
  opportunity: "Opportunity",
  technical: "Technical",
  seo: "SEO",
  conversion: "Conversion",
  marketing: "Marketing",
  competitor: "Competitor",
  revenue_risk: "Revenue risk",
  performance: "Performance",
  operational: "Operational",
  launch_blocker: "Launch blocker",
}

const SEVERITY_TONE = { high: "danger", medium: "warning", low: "muted" } as const
const NEEDS_DECISION: AgentTaskView["status"][] = ["proposed", "awaiting_approval", "approved"]
const CONFIDENCE_LABEL = {
  measured: "Measured",
  sourced: "Sourced",
  inferred: "Inferred",
  hypothesis: "Hypothesis",
} as const

function errorMessage(error: unknown, fallback: string): string {
  return (error as ApiError)?.message || fallback
}

export function AgentTeamPanels({
  initial,
  scheduler,
  onRefresh,
  projectId,
  mode = "full",
}: {
  initial: AgentsPageData
  scheduler: AgentSchedulerHealth
  onRefresh?: () => void
  /** Narrow the refreshes to one project. Already public on the detail page. */
  projectId?: string
  /** `work` drops the team stats, scheduler bar and activity for a detail page. */
  mode?: "full" | "work"
}) {
  const [findings, setFindings] = useState<AgentFindingView[]>(initial.findings)
  const [tasks, setTasks] = useState<AgentTaskView[]>(initial.tasks)
  const [activity, setActivity] = useState<AgentActivityView[]>(initial.activity)
  const [category, setCategory] = useState<AgentFindingCategory | "all">("all")
  const [busy, setBusy] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)

  const stats: AgentTeamStats = {
    ...initial.stats,
    openFindings: findings.length,
    highFindings: findings.filter((finding) => finding.severity === "high").length,
    openTasks: tasks.filter((task) => NEEDS_DECISION.includes(task.status)).length,
  }

  const visibleFindings = category === "all" ? findings : findings.filter((finding) => finding.category === category)
  const categories = Array.from(new Set(findings.map((finding) => finding.category)))
  const query = projectId ? `&projectId=${encodeURIComponent(projectId)}` : ""

  async function refresh() {
    setRefreshing(true)
    try {
      const [f, t, a] = await Promise.all([
        jsonFetcher<{ findings: AgentFindingView[] }>(`/api/agents/findings?status=open&limit=20${query}`),
        jsonFetcher<{ tasks: AgentTaskView[] }>(`/api/agents/tasks?status=open&limit=20${query}`),
        jsonFetcher<{ activity: AgentActivityView[] }>(`/api/agents/activity?limit=20${query}`),
      ])
      setFindings(f.findings)
      setTasks(t.tasks)
      setActivity(a.activity)
      onRefresh?.()
    } catch (error) {
      toast.error(errorMessage(error, "Could not refresh the team's work."))
    } finally {
      setRefreshing(false)
    }
  }

  async function setFindingStatus(finding: AgentFindingView, status: AgentFindingStatus) {
    setBusy(`finding:${finding.id}`)
    try {
      await patchJson<AgentFindingView>(`/api/agents/findings/${finding.id}`, { status })
      setFindings((current) =>
        status === "resolved" || status === "dismissed"
          ? current.filter((item) => item.id !== finding.id)
          : current.map((item) => (item.id === finding.id ? { ...item, status } : item)),
      )
      toast.success(status === "resolved" ? "Finding resolved." : "Finding dismissed.")
    } catch (error) {
      toast.error(errorMessage(error, "Could not update the finding."))
    } finally {
      setBusy(null)
    }
  }

  async function createTask(finding: AgentFindingView) {
    setBusy(`task-from:${finding.id}`)
    try {
      const task = await postJson<AgentTaskView>("/api/agents/tasks", { findingId: finding.id })
      setTasks((current) => (current.some((item) => item.id === task.id) ? current : [task, ...current]))
      toast.success("Task proposed. Approve it before anything runs.")
    } catch (error) {
      toast.error(errorMessage(error, "Could not create a task from this finding."))
    } finally {
      setBusy(null)
    }
  }

  async function decideTask(task: AgentTaskView, action: "approve" | "reject" | "execute" | "complete" | "cancel") {
    setBusy(`task:${task.id}`)
    try {
      const next = await patchJson<AgentTaskView>(`/api/agents/tasks/${task.id}`, { action })
      const closed = next.status === "completed" || next.status === "rejected" || next.status === "cancelled"
      setTasks((current) =>
        closed ? current.filter((item) => item.id !== task.id) : current.map((item) => (item.id === task.id ? next : item)),
      )
      toast.success(
        action === "approve"
          ? "Task approved."
          : action === "execute"
            ? "Task executed."
            : action === "complete"
              ? "Task marked done."
              : action === "reject"
                ? "Task rejected."
                : "Task cancelled.",
      )
    } catch (error) {
      toast.error(errorMessage(error, "Could not update the task."))
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {mode === "full" ? (
        <>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile
          icon={ListChecks}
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
        <StatTile icon={ClipboardList} label="Open tasks" value={stats.openTasks} hint="need your decision" tone="muted" />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-muted/20 px-3.5 py-2.5 text-xs text-muted-foreground">
        <span>
          Last sweep {scheduler.lastSweepAt ? relativeTime(scheduler.lastSweepAt) : "not yet"} · Next scheduled run{" "}
          {scheduler.nextRunAt ? relativeTime(scheduler.nextRunAt) : "none queued"}
        </span>
        <Button size="sm" variant="outline" onClick={() => void refresh()} disabled={refreshing}>
          {refreshing ? <Loader2 className="mr-2 size-3.5 animate-spin" /> : <RefreshCw className="mr-2 size-3.5" />}
          Refresh
        </Button>
      </div>
        </>
      ) : null}

      <SectionCard
        icon={Lightbulb}
        title="Shared findings"
        description="What the team has found, with the evidence it saw. A finding is measured, sourced, inferred or a hypothesis — and you can resolve or dismiss it."
        actions={
          <div className="flex flex-wrap gap-1.5">
            <button type="button" onClick={() => setCategory("all")}>
              <Chip tone={category === "all" ? "primary" : "muted"}>All</Chip>
            </button>
            {categories.map((item) => (
              <button key={item} type="button" onClick={() => setCategory(item)}>
                <Chip tone={category === item ? "primary" : "muted"}>{CATEGORY_LABELS[item]}</Chip>
              </button>
            ))}
          </div>
        }
      >
        {visibleFindings.length === 0 ? (
          <EmptyPanel
            headingLevel="h2"
            icon={Lightbulb}
            title="No open findings"
            description="When an agent finds something that needs attention, it lands here with its evidence and a proposed next step."
          />
        ) : (
          <div className="flex flex-col divide-y divide-border">
            {visibleFindings.map((finding) => {
              const evidence = finding.evidence[0]
              const working = busy === `finding:${finding.id}` || busy === `task-from:${finding.id}`
              return (
                <div id={`finding-${finding.id}`} key={finding.id} className="flex scroll-mt-24 flex-col gap-2 py-3 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-foreground">{finding.title}</p>
                      <p className="mt-0.5 text-xs leading-5 text-muted-foreground">{finding.detail}</p>
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                      <Chip tone={SEVERITY_TONE[finding.severity]}>{finding.severity}</Chip>
                      <Chip tone="muted">{CONFIDENCE_LABEL[finding.confidence]}</Chip>
                      <Chip tone="muted">{CATEGORY_LABELS[finding.category]}</Chip>
                    </div>
                  </div>
                  {evidence ? (
                    <p className="rounded-lg bg-muted/40 px-2.5 py-1.5 font-mono text-[11px] text-muted-foreground">
                      {evidence.label}
                      {evidence.value ? `: ${evidence.value}` : ""}
                      {evidence.url ? ` · ${evidence.url}` : ""}
                    </p>
                  ) : null}
                  <div className="flex flex-wrap items-center gap-2">
                    <Button size="sm" variant="outline" onClick={() => void createTask(finding)} disabled={working}>
                      {working ? <Loader2 className="mr-1.5 size-3.5 animate-spin" /> : <ClipboardList className="mr-1.5 size-3.5" />}
                      Propose task
                    </Button>
                    <Link
                      href={findingCofounderHref(finding)}
                      className="inline-flex items-center rounded-md px-2.5 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                    >
                      Ask co-founder
                    </Link>
                    <Button size="sm" variant="ghost" onClick={() => void setFindingStatus(finding, "resolved")} disabled={working}>
                      <CheckCircle2 className="mr-1.5 size-3.5" /> Resolve
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => void setFindingStatus(finding, "dismissed")} disabled={working}>
                      <X className="mr-1.5 size-3.5" /> Dismiss
                    </Button>
                    <Link href={`/agents/${finding.sourceAgentId}`} className="text-xs text-muted-foreground hover:underline">
                      From {finding.sourceAgentKind} · {relativeTime(finding.lastSeenAt)}
                    </Link>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </SectionCard>

      <SectionCard
        icon={ClipboardList}
        title="Task queue"
        description="Proposed work waits for your approval. Approving a low-risk growth task lets the team execute it; anything that spends credits or changes the site opens in Atai instead."
      >
        {tasks.length === 0 ? (
          <EmptyPanel
            headingLevel="h2"
            icon={ClipboardList}
            title="No open tasks"
            description="A Brief run proposes tasks here, and you can turn any finding into one."
          />
        ) : (
          <div className="flex flex-col divide-y divide-border">
            {tasks.map((task) => {
              const working = busy === `task:${task.id}`
              const awaiting = task.status === "proposed" || task.status === "awaiting_approval"
              return (
                <div id={`task-${task.id}`} key={task.id} className="flex scroll-mt-24 flex-col gap-2 py-3 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-foreground">{task.title}</p>
                      <p className="mt-0.5 text-xs leading-5 text-muted-foreground">{task.detail}</p>
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                      <Chip tone={SEVERITY_TONE[task.risk]}>{task.risk} risk</Chip>
                      <Chip tone="muted">{task.kind.replace(/_/g, " ")}</Chip>
                      <Chip tone={awaiting ? "warning" : "primary"}>{task.status.replace(/_/g, " ")}</Chip>
                    </div>
                  </div>
                  {task.expectedOutcome ? (
                    <p className="text-xs text-muted-foreground">Expected outcome: {task.expectedOutcome}</p>
                  ) : null}
                  <div className="flex flex-wrap items-center gap-2">
                    {awaiting ? (
                      <>
                        <Button size="sm" onClick={() => void decideTask(task, "approve")} disabled={working}>
                          {working ? <Loader2 className="mr-1.5 size-3.5 animate-spin" /> : <CheckCircle2 className="mr-1.5 size-3.5" />}
                          Approve
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => void decideTask(task, "reject")} disabled={working}>
                          Reject
                        </Button>
                      </>
                    ) : null}
                    {task.status === "approved" ? (
                      <>
                        {task.kind === "growth_task" ? (
                          <Button size="sm" onClick={() => void decideTask(task, "execute")} disabled={working}>
                            {working ? <Loader2 className="mr-1.5 size-3.5 animate-spin" /> : <ListChecks className="mr-1.5 size-3.5" />}
                            Execute
                          </Button>
                        ) : null}
                        <Button size="sm" variant="outline" onClick={() => void decideTask(task, "complete")} disabled={working}>
                          Mark done
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => void decideTask(task, "cancel")} disabled={working}>
                          Cancel
                        </Button>
                      </>
                    ) : null}
                    {task.status === "in_progress" ? (
                      <Button size="sm" variant="outline" onClick={() => void decideTask(task, "complete")} disabled={working}>
                        Mark done
                      </Button>
                    ) : null}
                    <Link href={`/agents/${task.sourceAgentId}`} className="text-xs text-muted-foreground hover:underline">
                      From {task.sourceAgentKind}
                    </Link>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </SectionCard>

      {mode === "full" ? (
      <SectionCard icon={ShieldAlert} title="Activity" description="What the team did, in order.">
        {activity.length === 0 ? (
          <EmptyPanel
            headingLevel="h2"
            icon={Eye}
            title="No activity yet"
            description="Runs, proposals, approvals and pauses appear here as the team works."
          />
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
      ) : null}
    </div>
  )
}
