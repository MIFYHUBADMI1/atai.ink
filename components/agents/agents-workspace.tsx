"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  Activity,
  ArrowRight,
  Bot,
  CalendarClock,
  Check,
  Copy,
  Download,
  Eye,
  FileText,
  GitCompare,
  Loader2,
  Pause,
  Play,
  Plus,
  Radar,
  Share2,
  Sparkles,
  Trash2,
  Wand2,
} from "lucide-react"
import { toast } from "sonner"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Skeleton } from "@/components/ui/skeleton"
import { Textarea } from "@/components/ui/textarea"
import { CreditsShortfallDialog, type JourneyCost } from "@/components/existing-business/credits-shortfall-dialog"
import { Chip, SectionCard } from "@/components/connected-business/page-ui"
import { deleteJson, jsonFetcher, patchJson, postJson, type ApiError } from "@/lib/client/api"
import { formatNumber, relativeTime, formatTimestamp } from "@/lib/client/format"
import {
  AGENT_DEFAULT_OBJECTIVES,
  AGENT_KIND_DESCRIPTIONS,
  AGENT_KIND_LABELS,
  AGENT_SCHEDULE_LABELS,
  AGENT_RUN_STATUS_LABELS,
  AGENT_KINDS,
  AGENT_SCHEDULES,
  MAX_INTERVAL_HOURS,
  MIN_INTERVAL_HOURS,
  defaultAgentName,
  describeRunTrigger,
  monthlyCostEstimate,
  normalizeIntervalHours,
  scheduleLabel,
} from "@/lib/agents/labels"
import { compareAgentRuns } from "@/lib/agents/compare"
import { agentReportFileName, agentReportMarkdown } from "@/lib/agents/report-export"
import type { AgentDetailData, AgentReportShareView, AgentRunView, AgentView, AgentsPageData } from "@/lib/agents/views"
import type {
  AgentReport,
  AutonomousAgentKind,
  AutonomousAgentSchedule,
} from "@/lib/types/autonomous-agents"
import { AgentReportView } from "./agent-report"
import { AgentTeamPanels } from "./agent-team-panels"

const KIND_ICON: Record<AutonomousAgentKind, typeof Bot> = {
  start: Sparkles,
  scout: Radar,
  optimize: Wand2,
  watch: Eye,
  brief: FileText,
}

const RUN_TONE: Record<string, string> = {
  queued: "border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-900 dark:bg-sky-950/40 dark:text-sky-300",
  running: "border-primary/30 bg-primary/10 text-primary",
  completed: "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300",
  failed: "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300",
  cancelled: "border-border bg-muted text-muted-foreground",
}

function runTone(status: string): string {
  return RUN_TONE[status] ?? RUN_TONE.cancelled
}

function isWorking(run: AgentRunView | null | undefined): boolean {
  return run?.status === "queued" || run?.status === "running"
}

function shortfallFor(cost: number, available: number): JourneyCost {
  return {
    readCost: 0,
    assessmentCost: cost,
    required: cost,
    available,
    shortfall: Math.max(0, cost - available),
    label: "an autonomous agent run",
  }
}

function toApiError(error: unknown): ApiError {
  return error as ApiError
}

function downloadMarkdown(filename: string, content: string) {
  const blob = new Blob([content], { type: "text/markdown;charset=utf-8" })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement("a")
  anchor.href = url
  anchor.download = filename
  anchor.click()
  URL.revokeObjectURL(url)
}

// ── Create dialog ───────────────────────────────────────────────────────────

export function CreateAgentDialog({
  open,
  onOpenChange,
  projects,
  cost,
  onCreated,
  endpoint = "/api/agents",
  fixedProjectName,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  projects: AgentsPageData["projects"]
  cost: number
  onCreated: (agent: AgentView) => void
  /** The business-addressed route omits the anchor project id from the body. */
  endpoint?: string
  fixedProjectName?: string
}) {
  const [kind, setKind] = useState<AutonomousAgentKind>("start")
  const [projectId, setProjectId] = useState(projects[0]?.id ?? "")
  const [schedule, setSchedule] = useState<AutonomousAgentSchedule>("manual")
  const [intervalHours, setIntervalHours] = useState(24)
  const [notifyByEmail, setNotifyByEmail] = useState(true)
  const [name, setName] = useState("")
  const [objective, setObjective] = useState("")
  const [creating, setCreating] = useState(false)

  const project = projects.find((option) => option.id === projectId)
  const businessName = fixedProjectName ?? project?.name ?? ""
  const effectiveName = name.trim() || (businessName ? defaultAgentName(kind, businessName) : "")

  useEffect(() => {
    if (!projectId && projects[0]) setProjectId(projects[0].id)
  }, [projectId, projects])

  useEffect(() => {
    setObjective("")
  }, [kind])

  async function create() {
    if ((!fixedProjectName && !projectId) || creating) return
    if (schedule === "custom" && normalizeIntervalHours(intervalHours) === null) {
      toast.error(`Choose between ${MIN_INTERVAL_HOURS} and ${MAX_INTERVAL_HOURS} hours.`)
      return
    }
    setCreating(true)
    try {
      const agent = await postJson<AgentView>(endpoint, {
        ...(fixedProjectName ? {} : { projectId }),
        kind,
        schedule,
        ...(schedule === "custom" ? { intervalHours } : {}),
        notifyByEmail,
        ...(name.trim() ? { name: name.trim() } : {}),
        ...(objective.trim() ? { objective: objective.trim() } : {}),
      })
      toast.success(
        schedule === "manual"
          ? "Agent created. Run it whenever you are ready."
          : "Agent created. Its first run is queued.",
      )
      onCreated(agent)
      onOpenChange(false)
      setName("")
      setObjective("")
      setSchedule("manual")
      setIntervalHours(24)
      setNotifyByEmail(true)
    } catch (error) {
      const err = toApiError(error)
      toast.error(err.message || "Could not create the agent.")
    } finally {
      setCreating(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-primary">Autonomous agents</p>
          <DialogTitle className="text-xl">Start an agent</DialogTitle>
          <p className="text-sm text-muted-foreground">
            Choose what it should watch and when it should work. It reads the business and writes a report. It never
            changes, publishes or spends anything without you.
          </p>
        </DialogHeader>

        <div className="space-y-5">
          <div>
            <Label className="mb-2 block">What should it do?</Label>
            <div className="grid gap-2 sm:grid-cols-3">
              {AGENT_KINDS.map((option) => {
                const Icon = KIND_ICON[option]
                const selected = kind === option
                return (
                  <button
                    key={option}
                    type="button"
                    onClick={() => setKind(option)}
                    className={`rounded-xl border p-3 text-left transition ${
                      selected ? "border-primary bg-primary/5" : "border-border bg-card hover:border-primary/40"
                    }`}
                  >
                    <Icon className={`size-4 ${selected ? "text-primary" : "text-muted-foreground"}`} />
                    <p className="mt-2 text-sm font-medium">{AGENT_KIND_LABELS[option]}</p>
                    <p className="mt-1 text-xs leading-5 text-muted-foreground">{AGENT_KIND_DESCRIPTIONS[option]}</p>
                  </button>
                )
              })}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              {fixedProjectName ? (
                <Label className="mb-1.5 block">Business</Label>
              ) : (
                <Label htmlFor="agent-project" className="mb-1.5 block">Business</Label>
              )}
              {fixedProjectName ? (
                <p className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-sm">{fixedProjectName}</p>
              ) : (
                <select
                  id="agent-project"
                  value={projectId}
                  onChange={(event) => setProjectId(event.target.value)}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                >
                  {projects.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.name}
                      {option.connectedBusiness ? " · connected" : ""}
                    </option>
                  ))}
                </select>
              )}
            </div>
            <div>
              <Label htmlFor="agent-schedule" className="mb-1.5 block">When should it run?</Label>
              <select
                id="agent-schedule"
                value={schedule}
                onChange={(event) => setSchedule(event.target.value as AutonomousAgentSchedule)}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
              >
                {AGENT_SCHEDULES.map((option) => (
                  <option key={option} value={option}>
                    {AGENT_SCHEDULE_LABELS[option]}
                  </option>
                ))}
              </select>
              {schedule === "hourly" || schedule === "custom" ? (
                <p className="mt-1.5 text-[11px] leading-5 text-muted-foreground">
                  Short intervals are checked whenever Atai&apos;s scheduler wakes. A daily scheduler is the floor, so a
                  run can start later than the hour you picked.
                </p>
              ) : null}
              {schedule === "custom" ? (
                <div className="mt-2">
                  <Label htmlFor="agent-interval" className="mb-1.5 block">Every how many hours?</Label>
                  <Input
                    id="agent-interval"
                    type="number"
                    min={MIN_INTERVAL_HOURS}
                    max={MAX_INTERVAL_HOURS}
                    value={intervalHours}
                    onChange={(event) => setIntervalHours(Number(event.target.value))}
                  />
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    {MIN_INTERVAL_HOURS} to {MAX_INTERVAL_HOURS} hours. The first run starts now.
                  </p>
                </div>
              ) : null}
            </div>
          </div>

          <div>
            <Label htmlFor="agent-name" className="mb-1.5 block">Name</Label>
            <Input
              id="agent-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder={effectiveName || "Name this agent"}
              maxLength={120}
            />
          </div>

          <div>
            <Label htmlFor="agent-objective" className="mb-1.5 block">Objective</Label>
            <Textarea
              id="agent-objective"
              value={objective}
              onChange={(event) => setObjective(event.target.value)}
              placeholder={AGENT_DEFAULT_OBJECTIVES[kind]}
              rows={4}
              maxLength={2_000}
            />
            <p className="mt-1.5 text-xs text-muted-foreground">
              Leave it blank to use the default objective for {AGENT_KIND_LABELS[kind].toLowerCase()}.
            </p>
          </div>

          <label className="flex items-start gap-3 rounded-xl border border-border bg-muted/20 p-3">
            <input
              type="checkbox"
              checked={notifyByEmail}
              onChange={(event) => setNotifyByEmail(event.target.checked)}
              className="mt-0.5 size-4 accent-primary"
            />
            <span className="min-w-0">
              <span className="block text-sm font-medium">Email me when a run finishes</span>
              <span className="mt-0.5 block text-xs leading-5 text-muted-foreground">
                One email per run with the findings, the next step and a link back to Atai. Turn it off any time.
              </span>
            </span>
          </label>

          <div className="rounded-xl border border-border bg-muted/30 p-3 text-xs leading-5 text-muted-foreground">
            <p className="font-medium text-foreground">What it can and cannot do</p>
            <p className="mt-1">
              It can read the business&apos;s plan, build state, assessment, analytics, growth view and site evidence.
              It cannot build, deploy, publish, purchase, delete or change a record. A run costs{" "}
              <span className="font-mono text-foreground">{formatNumber(cost)} credits</span> and is refunded if it
              fails.
              {schedule !== "manual" ? (
                <>
                  {" "}At this schedule that is about{" "}
                  <span className="font-mono text-foreground">
                    {formatNumber(monthlyCostEstimate(schedule, cost, intervalHours))} credits
                  </span>{" "}
                  a month.
                </>
              ) : null}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-muted-foreground">
              {schedule === "manual" ? "Manual agents never run until you press Run now." : "The first run starts now."}
            </p>
            <Button onClick={create} disabled={(!fixedProjectName && !projectId) || creating}>
              {creating ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Plus className="mr-2 size-4" />}
              Create agent
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}

// ── Shared actions ──────────────────────────────────────────────────────────

function DeleteAgentDialog({
  open,
  onOpenChange,
  agentId,
  agentName,
  onDeleted,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  agentId: string
  agentName: string
  onDeleted: () => void
}) {
  const [deleting, setDeleting] = useState(false)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Delete {agentName}?</DialogTitle>
          <p className="text-sm text-muted-foreground">
            Its run history and reports are deleted with it. Any queued run is refunded. This cannot be undone.
          </p>
        </DialogHeader>
        <div className="mt-2 flex justify-end gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={deleting}>
            Keep it
          </Button>
          <Button
            variant="destructive"
            disabled={deleting}
            onClick={async () => {
              setDeleting(true)
              try {
                await deleteJson("/api/agents/" + encodeURIComponent(agentId))
                onDeleted()
                onOpenChange(false)
              } catch (error) {
                toast.error(toApiError(error).message || "Could not delete the agent.")
              } finally {
                setDeleting(false)
              }
            }}
          >
            {deleting ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Trash2 className="mr-2 size-4" />}
            Delete agent
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

// ── List ────────────────────────────────────────────────────────────────────

export function AgentsWorkspace({ initial }: { initial: AgentsPageData }) {
  const router = useRouter()
  const [agents, setAgents] = useState(initial.agents)
  const [createOpen, setCreateOpen] = useState(false)
  const [pendingRun, setPendingRun] = useState<string | null>(null)
  const [shortfall, setShortfall] = useState<JourneyCost | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<AgentView | null>(null)
  const [projectFilter, setProjectFilter] = useState<string>("all")

  const visibleAgents =
    projectFilter === "all" ? agents : agents.filter((agent) => agent.projectId === projectFilter)
  const working = visibleAgents.filter((agent) => isWorking(agent.latestRun)).length
  const planDenied = initial.planDenied
  const visibleFindings =
    projectFilter === "all" ? initial.findings : initial.findings.filter((finding) => finding.projectId === projectFilter)
  const visibleTasks =
    projectFilter === "all" ? initial.tasks : initial.tasks.filter((task) => task.projectId === projectFilter)
  const visibleActivity =
    projectFilter === "all" ? initial.activity : initial.activity.filter((item) => item.projectId === projectFilter)
  const visibleNextRun = visibleAgents.reduce<number | null>(
    (next, agent) =>
      agent.status === "active" && agent.nextRunAt && (!next || agent.nextRunAt < next) ? agent.nextRunAt : next,
    null,
  )
  const panelInitial: AgentsPageData = {
    ...initial,
    agents: visibleAgents,
    findings: visibleFindings,
    tasks: visibleTasks,
    activity: visibleActivity,
    stats:
      projectFilter === "all"
        ? initial.stats
        : {
            ...initial.stats,
            agentCount: visibleAgents.length,
            activeCount: visibleAgents.filter((agent) => agent.status === "active").length,
            pausedCount: visibleAgents.filter((agent) => agent.status === "paused").length,
            workingCount: working,
            openFindings: visibleFindings.length,
            highFindings: visibleFindings.filter((finding) => finding.severity === "high").length,
            openTasks: visibleTasks.filter((task) =>
              task.status === "proposed" || task.status === "awaiting_approval" || task.status === "approved",
            ).length,
            lastRunAt: visibleAgents.reduce<number | null>(
              (latest, agent) => (agent.lastRunAt && (!latest || agent.lastRunAt > latest) ? agent.lastRunAt : latest),
              null,
            ),
          },
  }

  const patchAgent = useCallback((next: AgentView) => {
    setAgents((current) => current.map((agent) => (agent.id === next.id ? next : agent)))
  }, [])

  async function runNow(agent: AgentView) {
    if (pendingRun) return
    setPendingRun(agent.id)
    try {
      const run = await postJson<AgentRunView>(`/api/agents/${agent.id}/run`)
      patchAgent({ ...agent, latestRun: run })
      toast.success("Agent run queued. Its report will appear here.")
      window.setTimeout(() => router.refresh(), 4_000)
    } catch (error) {
      const err = toApiError(error)
      if (err.code === "INSUFFICIENT_CREDITS") {
        const required = Number(err.meta?.required ?? initial.cost)
        const available = Number(err.meta?.available ?? 0)
        setShortfall(shortfallFor(required, available))
      } else {
        toast.error(err.message || "Could not start the agent.")
      }
    } finally {
      setPendingRun(null)
    }
  }

  async function toggle(agent: AgentView) {
    try {
      const next = await patchJson<AgentView>(`/api/agents/${agent.id}`, {
        status: agent.status === "active" ? "paused" : "active",
      })
      patchAgent(next)
      toast.success(next.status === "active" ? "Agent resumed." : "Agent paused.")
    } catch (error) {
      toast.error(toApiError(error).message || "Could not update the agent.")
    }
  }

  if (!initial.enabled) {
    return (
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-5 px-6 py-10 lg:px-10">
        <AgentHeader count={0} working={0} />
        <SectionCard icon={Bot} title="Autonomous agents are paused" description="The operator has switched this surface off. Nothing is running.">
          <p className="text-sm text-muted-foreground">Existing agents and reports are kept and will return when it is switched back on.</p>
        </SectionCard>
      </div>
    )
  }

  if (initial.projects.length === 0) {
    return (
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-5 px-6 py-10 lg:px-10">
        <AgentHeader count={0} working={0} />
        <SectionCard
          icon={Bot}
          title="An agent needs a business to watch"
          description="Build an application, or connect a business that already runs. Then a Start, Scout, Optimize, Watch or Brief agent can read it and report."
        >
          <div className="flex flex-wrap gap-2">
            <Link href="/new">
              <Button size="sm">Build an application</Button>
            </Link>
            <Link href="/new/existing">
              <Button size="sm" variant="outline">Connect a business</Button>
            </Link>
          </div>
        </SectionCard>
      </div>
    )
  }

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-5 px-6 py-10 lg:px-10">
      <AgentHeader
        count={visibleAgents.length}
        working={working}
        onCreate={planDenied ? undefined : () => setCreateOpen(true)}
      />

      {initial.projects.length > 1 ? (
        <div className="flex flex-wrap items-center gap-2">
          <Label htmlFor="agent-filter" className="text-xs text-muted-foreground">
            Business
          </Label>
          <select
            id="agent-filter"
            value={projectFilter}
            onChange={(event) => setProjectFilter(event.target.value)}
            className="rounded-lg border border-border bg-background px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
          >
            <option value="all">All businesses</option>
            {initial.projects.map((project) => (
              <option key={project.id} value={project.id}>
                {project.name}
                {project.connectedBusiness ? " · connected" : ""}
              </option>
            ))}
          </select>
        </div>
      ) : null}

      {planDenied ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
          <p className="font-medium">Autonomous agents are not included on your current plan.</p>
          <p className="mt-1 text-xs leading-5">
            {planDenied} Existing agents are kept and can be paused or deleted; they cannot start a new run until the
            plan includes them again.
          </p>
          <Link href="/settings/billing" className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
            View plans <ArrowRight className="size-3.5" />
          </Link>
        </div>
      ) : null}

      {visibleAgents.length === 0 ? (
        <SectionCard
          icon={Sparkles}
          title={
            planDenied
              ? "No agents to manage"
              : agents.length > 0
                ? "No agents for this business"
                : "Start your first autonomous agent"
          }
          description={
            planDenied
              ? "This plan does not include autonomous agents. Move to a plan that does to start a Start, Scout, Optimize, Watch or Brief agent."
              : agents.length > 0
                ? "Choose another business above, or start an agent for this one."
                : "An agent works without a prompt. It reads one business on a schedule you choose and writes what it found and what to do next."
          }
        >
          <div className="flex flex-wrap items-center gap-2">
            {planDenied ? (
              <Link href="/settings/billing">
                <Button size="sm">View plans</Button>
              </Link>
            ) : (
              <>
                <Button size="sm" onClick={() => setCreateOpen(true)}>
                  <Plus className="mr-2 size-4" /> Start an agent
                </Button>
                <span className="text-xs text-muted-foreground">
                  One run costs {formatNumber(initial.cost)} credits and is refunded if it fails.
                </span>
              </>
            )}
          </div>
        </SectionCard>
      ) : (
        <div className="grid gap-3">
          {visibleAgents.map((agent) => (
            <AgentCard
              key={agent.id}
              agent={agent}
              pending={pendingRun === agent.id}
              canRun={!planDenied}
              onRun={() => void runNow(agent)}
              onToggle={() => void toggle(agent)}
              onDelete={() => setDeleteTarget(agent)}
            />
          ))}
        </div>
      )}

      {planDenied ? null : (
        <AgentTeamPanels
          key={projectFilter}
          initial={panelInitial}
          scheduler={{ ...initial.scheduler, nextRunAt: visibleNextRun }}
          projectId={projectFilter === "all" ? undefined : projectFilter}
          onRefresh={() => router.refresh()}
        />
      )}

      <div className="rounded-xl border border-border bg-muted/20 p-4 text-xs leading-5 text-muted-foreground">
        <p className="flex items-center gap-2 font-medium text-foreground">
          <Activity className="size-3.5 text-primary" /> How agents work
        </p>
        <p className="mt-1">
          An agent reads, it does not act. Every finding carries the evidence the agent saw. The founder decides what
          to build, publish or spend. Active agents run on their schedule while you have enough credits; if the balance
          is short, the agent pauses and says why.
        </p>
      </div>

      {planDenied ? null : (
        <CreateAgentDialog
          open={createOpen}
          onOpenChange={setCreateOpen}
          projects={initial.projects}
          cost={initial.cost}
          onCreated={(agent) => {
            setProjectFilter("all")
            setAgents((current) => [agent, ...current])
          }}
        />
      )}
      <CreditsShortfallDialog
        open={Boolean(shortfall)}
        onOpenChange={(open) => {
          if (!open) setShortfall(null)
        }}
        cost={shortfall}
        businessName="this agent"
        stepLabel="Agent run"
        stepHint="A run reads the business and writes a report. Nothing is taken until the run starts."
        variant="purchase"
      />
      {deleteTarget ? (
        <DeleteAgentDialog
          open
          onOpenChange={(open) => {
            if (!open) setDeleteTarget(null)
          }}
          agentId={deleteTarget.id}
          agentName={deleteTarget.name}
          onDeleted={() => setAgents((current) => current.filter((agent) => agent.id !== deleteTarget.id))}
        />
      ) : null}
    </div>
  )
}

function AgentHeader({
  count,
  working,
  onCreate,
}: {
  count: number
  working: number
  onCreate?: () => void
}) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">Autonomous agents</h1>
          <Chip tone="primary">Start · Scout · Optimize · Watch · Brief</Chip>
          {working > 0 ? <Chip tone="warning">{working} working</Chip> : null}
        </div>
        <p className="mt-1 max-w-2xl text-sm leading-6 text-muted-foreground">
          Agents that work without a prompt. They read one business on your schedule, write what they found, and
          propose the next step. You keep every decision.
        </p>
      </div>
      <div className="flex items-center gap-2">
        {count > 0 ? <span className="text-xs text-muted-foreground">{count} agent{count === 1 ? "" : "s"}</span> : null}
        {onCreate ? (
          <Button size="sm" onClick={onCreate}>
            <Plus className="mr-2 size-4" /> Start an agent
          </Button>
        ) : null}
      </div>
    </header>
  )
}

function AgentCard({
  agent,
  pending,
  canRun,
  onRun,
  onToggle,
  onDelete,
}: {
  agent: AgentView
  pending: boolean
  canRun: boolean
  onRun: () => void
  onToggle: () => void
  onDelete: () => void
}) {
  const Icon = KIND_ICON[agent.kind]
  const run = agent.latestRun
  return (
    <Card>
      <CardContent className="p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Icon className="size-5" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <Link href={`/agents/${agent.id}`} className="truncate text-sm font-semibold hover:underline">
                  {agent.name}
                </Link>
                <Badge variant="secondary" className="text-[10px]">{AGENT_KIND_LABELS[agent.kind]}</Badge>
                <span className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${
                  agent.status === "active"
                    ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300"
                    : "border-border bg-muted text-muted-foreground"
                }`}>
                  {agent.status === "active" ? "Active" : "Paused"}
                </span>
              </div>
              <p className="mt-1 truncate text-xs text-muted-foreground">
                {agent.projectName} · {scheduleLabel(agent.schedule, agent.intervalHours ?? undefined)}
                {agent.nextRunAt && agent.status === "active" ? ` · next ${relativeTime(agent.nextRunAt)}` : ""}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="outline" onClick={onToggle}>
              {agent.status === "active" ? <Pause className="mr-1.5 size-3.5" /> : <Play className="mr-1.5 size-3.5" />}
              {agent.status === "active" ? "Pause" : "Resume"}
            </Button>
            <Button size="sm" onClick={onRun} disabled={!canRun || pending || isWorking(run)} title={canRun ? undefined : "Your current plan does not include autonomous agent runs."}>
              {pending || isWorking(run) ? <Loader2 className="mr-1.5 size-3.5 animate-spin" /> : <Play className="mr-1.5 size-3.5" />}
              Run now
            </Button>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
          {run ? (
            <>
              <span className={`rounded-full border px-2 py-0.5 font-medium ${runTone(run.status)}`}>
                {AGENT_RUN_STATUS_LABELS[run.status]}
              </span>
              <span className="text-muted-foreground">{relativeTime(run.createdAt)}</span>
              {run.report?.summary ? <span className="truncate text-muted-foreground">{run.report.summary}</span> : null}
              {run.error ? <span className="truncate text-rose-600">{run.error}</span> : null}
            </>
          ) : (
            <span className="text-muted-foreground">No runs yet.</span>
          )}
          {agent.lastError && agent.lastError !== run?.error ? (
            <span className="truncate text-rose-600">{agent.lastError}</span>
          ) : null}
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-3">
          <Link href={`/agents/${agent.id}`} className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
            Open agent <ArrowRight className="size-3.5" />
          </Link>
          <Button variant="ghost" size="sm" onClick={onDelete} className="text-muted-foreground hover:text-destructive">
            <Trash2 className="mr-1.5 size-3.5" /> Delete
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}

// ── Detail ──────────────────────────────────────────────────────────────────

export function AgentDetailWorkspace({ initial, initialRunId }: { initial: AgentDetailData; initialRunId?: string }) {
  const router = useRouter()
  const [agent, setAgent] = useState(initial.agent)
  const [runs, setRuns] = useState(initial.runs)
  const [selectedId, setSelectedId] = useState<string | null>(() => {
    if (initialRunId && initial.runs.some((run) => run.id === initialRunId)) return initialRunId
    return initial.runs.find((run) => run.report)?.id ?? initial.runs[0]?.id ?? null
  })
  const [pendingRun, setPendingRun] = useState(false)
  const [shortfall, setShortfall] = useState<JourneyCost | null>(null)
  const [editOpen, setEditOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [shareOpen, setShareOpen] = useState(false)
  const [compareOpen, setCompareOpen] = useState(false)

  const selected = useMemo(() => runs.find((run) => run.id === selectedId) ?? null, [runs, selectedId])
  const working = isWorking(agent.latestRun)
  const planDenied = initial.planDenied

  const refresh = useCallback(async () => {
    try {
      const detail = await jsonFetcher<AgentDetailData>(`/api/agents/${agent.id}`)
      setAgent(detail.agent)
      setRuns(detail.runs)
      if (!selectedId || !detail.runs.some((run) => run.id === selectedId)) {
        setSelectedId(detail.runs.find((run) => run.report)?.id ?? detail.runs[0]?.id ?? null)
      }
    } catch {
      // Keep the last good view; the next poll or focus retries.
    }
  }, [agent.id, selectedId])

  useEffect(() => {
    if (!working) return
    const interval = window.setInterval(() => void refresh(), 5_000)
    return () => window.clearInterval(interval)
  }, [refresh, working])

  async function runNow() {
    if (pendingRun) return
    setPendingRun(true)
    try {
      const run = await postJson<AgentRunView>(`/api/agents/${agent.id}/run`)
      setRuns((current) => [run, ...current])
      setSelectedId(run.id)
      setAgent((current) => ({ ...current, latestRun: run }))
      toast.success("Agent run queued. The report appears here when it finishes.")
    } catch (error) {
      const err = toApiError(error)
      if (err.code === "INSUFFICIENT_CREDITS") {
        setShortfall(shortfallFor(Number(err.meta?.required ?? initial.cost), Number(err.meta?.available ?? 0)))
      } else {
        toast.error(err.message || "Could not start the agent.")
      }
    } finally {
      setPendingRun(false)
    }
  }

  async function toggle() {
    try {
      const next = await patchJson<AgentView>(`/api/agents/${agent.id}`, {
        status: agent.status === "active" ? "paused" : "active",
      })
      setAgent(next)
      toast.success(next.status === "active" ? "Agent resumed." : "Agent paused.")
    } catch (error) {
      toast.error(toApiError(error).message || "Could not update the agent.")
    }
  }

  function exportSelected() {
    if (!selected?.report) return
    downloadMarkdown(
      agentReportFileName({ agentName: agent.name, generatedAt: selected.report.generatedAt }),
      agentReportMarkdown({
        agentName: agent.name,
        kind: agent.kind,
        projectName: agent.projectName,
        report: selected.report,
      }),
    )
    toast.success("Report downloaded.")
  }

  const Icon = KIND_ICON[agent.kind]

  if (!initial.enabled) {
    return (
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-6 py-10 lg:px-10">
        <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">Autonomous agents are paused</h1>
        <p className="text-sm leading-6 text-muted-foreground">
          The operator has switched this surface off. This agent and its reports are kept and will return when it is
          switched back on.
        </p>
      </div>
    )
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-6 py-10 lg:px-10">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <Link href="/agents" className="text-xs font-medium text-muted-foreground hover:text-foreground">
            ← All agents
          </Link>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <span className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Icon className="size-5" />
            </span>
            <h1 className="min-w-0 truncate text-xl font-semibold tracking-tight sm:text-2xl">{agent.name}</h1>
            <Badge variant="secondary" className="text-[10px]">{AGENT_KIND_LABELS[agent.kind]}</Badge>
            <span className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${
              agent.status === "active"
                ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300"
                : "border-border bg-muted text-muted-foreground"
            }`}>
              {agent.status === "active" ? "Active" : "Paused"}
            </span>
          </div>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
            {agent.projectName} · {scheduleLabel(agent.schedule, agent.intervalHours ?? undefined)}
            {agent.nextRunAt && agent.status === "active" ? ` · next run ${relativeTime(agent.nextRunAt)}` : ""}
            {agent.lastRunAt ? ` · last run ${relativeTime(agent.lastRunAt)}` : ""}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => setEditOpen(true)}>Edit</Button>
          <Button size="sm" variant="outline" onClick={toggle}>
            {agent.status === "active" ? <Pause className="mr-1.5 size-3.5" /> : <Play className="mr-1.5 size-3.5" />}
            {agent.status === "active" ? "Pause" : "Resume"}
          </Button>
          <Button size="sm" onClick={runNow} disabled={planDenied !== null || pendingRun || working}>
            {pendingRun || working ? <Loader2 className="mr-1.5 size-3.5 animate-spin" /> : <Play className="mr-1.5 size-3.5" />}
            Run now
          </Button>
        </div>
      </div>

      <div className="rounded-xl border border-border bg-muted/20 p-3.5">
        <p className="flex items-center gap-2 text-xs font-medium text-foreground">
          <CalendarClock className="size-3.5 text-primary" /> Objective
        </p>
        <p className="mt-1 whitespace-pre-line text-sm leading-6 text-muted-foreground">{agent.objective}</p>
      </div>

      {planDenied ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
          <p className="font-medium">This plan does not include autonomous agent runs.</p>
          <p className="mt-1 text-xs leading-5">
            {planDenied} You can still pause, edit or delete this agent and read its past reports.
          </p>
          <Link href="/settings/billing" className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
            View plans <ArrowRight className="size-3.5" />
          </Link>
        </div>
      ) : null}

      {agent.lastError && agent.lastError !== selected?.error ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
          {agent.lastError}
        </div>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-3">
          {selected ? (
            <Card>
              <CardContent className="p-4 sm:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 pb-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold">Report</p>
                      <span className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${runTone(selected.status)}`}>
                        {AGENT_RUN_STATUS_LABELS[selected.status]}
                      </span>
                      <span className="text-xs text-muted-foreground">{formatTimestamp(selected.createdAt)}</span>
                      <Badge variant="secondary" className="text-[10px]">
                        {selected.source === "schedule"
                          ? "Scheduled"
                          : selected.source === "event"
                            ? "Event-triggered"
                            : "Manual"}
                      </Badge>
                      {selected.source !== "manual" ? (
                        <span className="text-xs text-muted-foreground">
                          Ran because of {describeRunTrigger(selected.source, selected.trigger)}
                        </span>
                      ) : null}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {selected.status === "queued" || selected.status === "running" ? (
                        <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                          <Loader2 className="size-3.5 animate-spin" /> Reading the business…
                        </span>
                      ) : null}
                      {selected.report ? (
                        <>
                          <Button size="sm" variant="outline" onClick={exportSelected}>
                            <Download className="mr-1.5 size-3.5" /> Export
                          </Button>
                          <Button size="sm" variant="outline" onClick={() => setShareOpen(true)}>
                            <Share2 className="mr-1.5 size-3.5" /> Share
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setCompareOpen(true)}
                            disabled={runs.filter((run) => run.report).length < 2}
                          >
                            <GitCompare className="mr-1.5 size-3.5" /> Compare
                          </Button>
                        </>
                      ) : null}
                    </div>
                  </div>
                <div className="pt-4">
                  {selected.report ? (
                    <AgentReportView report={selected.report} />
                  ) : selected.error ? (
                    <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-200">
                      <p className="font-medium">This run did not finish.</p>
                      <p className="mt-1 text-xs leading-5">{selected.error}</p>
                      <p className="mt-2 text-xs">The charge for a failed run is refunded.</p>
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      {selected.status === "queued" || selected.status === "running"
                        ? "The agent is working. This page refreshes on its own."
                        : "No report was written for this run."}
                    </p>
                  )}
                </div>
              </CardContent>
            </Card>
          ) : (
            <SectionCard icon={Bot} title="No runs yet" description="Press Run now to have this agent read the business and write its first report.">
              <p className="text-xs text-muted-foreground">A run costs {formatNumber(initial.cost)} credits and is refunded if it fails.</p>
            </SectionCard>
          )}
        </div>

        <aside className="min-w-0">
          <Card>
            <CardContent className="p-4">
              <p className="text-sm font-semibold">Run history</p>
              <p className="mt-1 text-xs text-muted-foreground">{runs.length === 0 ? "Nothing yet." : `${runs.length} run${runs.length === 1 ? "" : "s"}`}</p>
              <div className="mt-3 space-y-1.5">
                {runs.map((run) => (
                  <button
                    key={run.id}
                    type="button"
                    onClick={() => setSelectedId(run.id)}
                    className={`w-full rounded-lg border px-2.5 py-2 text-left transition ${
                      selectedId === run.id ? "border-primary/40 bg-primary/5" : "border-border bg-card hover:border-primary/30"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className={`rounded-full border px-1.5 py-0.5 text-[10px] font-medium ${runTone(run.status)}`}>
                        {AGENT_RUN_STATUS_LABELS[run.status]}
                      </span>
                      <span className="text-[10px] text-muted-foreground">{relativeTime(run.createdAt)}</span>
                    </div>
                    <p className="mt-1 truncate text-xs text-muted-foreground">
                      {run.report?.summary || run.error || "No report yet."}
                    </p>
                  </button>
                ))}
              </div>
            </CardContent>
          </Card>

          <div className="mt-3 rounded-xl border border-border bg-muted/20 p-3.5 text-xs leading-5 text-muted-foreground">
            <p className="font-medium text-foreground">Budget</p>
            <p className="mt-1">
              {initial.budget.runsToday}/{initial.budget.maxRuns} runs today ·{" "}
              {formatNumber(initial.budget.creditsToday)}/{formatNumber(initial.budget.maxCredits)} credits
            </p>
          </div>

          <div className="mt-3 rounded-xl border border-border bg-muted/20 p-3.5 text-xs leading-5 text-muted-foreground">
            <p className="font-medium text-foreground">Read-only by design</p>
            <p className="mt-1">
              This agent has no tool that builds, deploys, publishes or spends. It reads and reports; you decide.
            </p>
            <Button variant="ghost" size="sm" onClick={() => setDeleteOpen(true)} className="mt-2 h-auto px-0 text-muted-foreground hover:text-destructive">
              <Trash2 className="mr-1.5 size-3.5" /> Delete this agent
            </Button>
          </div>
        </aside>
      </div>

      {planDenied ? null : (
        <AgentTeamPanels
          initial={{
            agents: [agent],
            projects: [],
            findings: initial.findings,
            tasks: initial.tasks,
            activity: [],
            stats: {
              agentCount: 1,
              activeCount: agent.status === "active" ? 1 : 0,
              pausedCount: agent.status === "paused" ? 1 : 0,
              workingCount: isWorking(agent.latestRun) ? 1 : 0,
              openFindings: initial.findings.length,
              highFindings: initial.findings.filter((finding) => finding.severity === "high").length,
              openTasks: initial.tasks.length,
              lastRunAt: agent.lastRunAt,
            },
            scheduler: { lastSweepAt: null, nextRunAt: agent.nextRunAt, mode: "request" },
            cost: initial.cost,
            enabled: initial.enabled,
            planDenied: initial.planDenied,
            agentCount: 1,
          }}
          scheduler={{ lastSweepAt: null, nextRunAt: agent.nextRunAt, mode: "request" }}
          projectId={agent.projectId}
          mode="work"
        />
      )}

      <CreditsShortfallDialog
        open={Boolean(shortfall)}
        onOpenChange={(open) => {
          if (!open) setShortfall(null)
        }}
        cost={shortfall}
        businessName={agent.projectName}
        stepLabel="Agent run"
        stepHint="A run reads the business and writes a report. Nothing is taken until the run starts."
        variant="purchase"
      />

      <EditAgentDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        agent={agent}
        onSaved={(next) => {
          setAgent(next)
          setEditOpen(false)
          toast.success("Agent updated.")
        }}
      />

      {selected?.report ? (
        <ShareReportDialog
          open={shareOpen}
          onOpenChange={setShareOpen}
          agentId={agent.id}
          runId={selected.id}
          agentName={agent.name}
        />
      ) : null}

      <CompareRunsDialog
        open={compareOpen}
        onOpenChange={setCompareOpen}
        runs={runs}
        initialAfterId={selected?.id}
      />

      {deleteOpen ? (
        <DeleteAgentDialog
          open
          onOpenChange={setDeleteOpen}
          agentId={agent.id}
          agentName={agent.name}
          onDeleted={() => {
            toast.success("Agent deleted.")
            router.push("/agents")
            router.refresh()
          }}
        />
      ) : null}
    </div>
  )
}

function EditAgentDialog({
  open,
  onOpenChange,
  agent,
  onSaved,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  agent: AgentView
  onSaved: (agent: AgentView) => void
}) {
  const [name, setName] = useState(agent.name)
  const [objective, setObjective] = useState(agent.objective)
  const [schedule, setSchedule] = useState<AutonomousAgentSchedule>(agent.schedule)
  const [intervalHours, setIntervalHours] = useState(agent.intervalHours ?? 24)
  const [notifyByEmail, setNotifyByEmail] = useState(agent.notifyByEmail)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    setName(agent.name)
    setObjective(agent.objective)
    setSchedule(agent.schedule)
    setIntervalHours(agent.intervalHours ?? 24)
    setNotifyByEmail(agent.notifyByEmail)
  }, [agent])

  async function save() {
    if (saving) return
    if (schedule === "custom" && normalizeIntervalHours(intervalHours) === null) {
      toast.error(`Choose between ${MIN_INTERVAL_HOURS} and ${MAX_INTERVAL_HOURS} hours.`)
      return
    }
    setSaving(true)
    try {
      const next = await patchJson<AgentView>(`/api/agents/${agent.id}`, {
        name: name.trim(),
        objective: objective.trim(),
        schedule,
        ...(schedule === "custom" ? { intervalHours } : {}),
        notifyByEmail,
      })
      onSaved(next)
    } catch (error) {
      toast.error(toApiError(error).message || "Could not update the agent.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Edit agent</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div>
            <Label htmlFor="edit-agent-name" className="mb-1.5 block">Name</Label>
            <Input id="edit-agent-name" value={name} onChange={(event) => setName(event.target.value)} maxLength={120} />
          </div>
          <div>
            <Label htmlFor="edit-agent-schedule" className="mb-1.5 block">Schedule</Label>
            <select
              id="edit-agent-schedule"
              value={schedule}
              onChange={(event) => setSchedule(event.target.value as AutonomousAgentSchedule)}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
            >
              {AGENT_SCHEDULES.map((option) => (
                <option key={option} value={option}>{AGENT_SCHEDULE_LABELS[option]}</option>
              ))}
            </select>
            {schedule === "custom" ? (
              <div className="mt-2">
                <Label htmlFor="edit-agent-interval" className="mb-1.5 block">Every how many hours?</Label>
                <Input
                  id="edit-agent-interval"
                  type="number"
                  min={MIN_INTERVAL_HOURS}
                  max={MAX_INTERVAL_HOURS}
                  value={intervalHours}
                  onChange={(event) => setIntervalHours(Number(event.target.value))}
                />
              </div>
            ) : null}
          </div>
          <div>
            <Label htmlFor="edit-agent-objective" className="mb-1.5 block">Objective</Label>
            <Textarea
              id="edit-agent-objective"
              value={objective}
              onChange={(event) => setObjective(event.target.value)}
              rows={5}
              maxLength={2_000}
            />
          </div>
          <label className="flex items-start gap-3 rounded-xl border border-border bg-muted/20 p-3">
            <input
              type="checkbox"
              checked={notifyByEmail}
              onChange={(event) => setNotifyByEmail(event.target.checked)}
              className="mt-0.5 size-4 accent-primary"
            />
            <span className="min-w-0">
              <span className="block text-sm font-medium">Email me when a run finishes</span>
              <span className="mt-0.5 block text-xs leading-5 text-muted-foreground">
                One email per run with the findings, the next step and a link back to Atai.
              </span>
            </span>
          </label>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>Cancel</Button>
            <Button onClick={save} disabled={saving || !name.trim() || !objective.trim()}>
              {saving ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
              Save
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}

function ShareReportDialog({
  open,
  onOpenChange,
  agentId,
  runId,
  agentName,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  agentId: string
  runId: string
  agentName: string
}) {
  const [share, setShare] = useState<AgentReportShareView | null>(null)
  const [loading, setLoading] = useState(false)
  const [working, setWorking] = useState(false)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!open) return
    let active = true
    setLoading(true)
    setCopied(false)
    jsonFetcher<{ share: AgentReportShareView | null }>(`/api/agents/${agentId}/runs/${runId}/share`)
      .then((data) => {
        if (active) setShare(data.share)
      })
      .catch(() => {
        if (active) setShare(null)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [open, agentId, runId])

  async function create() {
    if (working) return
    setWorking(true)
    try {
      const data = await postJson<{ share: AgentReportShareView }>(
        `/api/agents/${agentId}/runs/${runId}/share`,
      )
      setShare(data.share)
      setCopied(false)
      toast.success("Share link created.")
    } catch (error) {
      toast.error(toApiError(error).message || "Could not create the link.")
    } finally {
      setWorking(false)
    }
  }

  async function revoke() {
    if (working) return
    setWorking(true)
    try {
      await deleteJson(`/api/agents/${agentId}/runs/${runId}/share`)
      setShare(null)
      toast.success("Share link revoked.")
    } catch (error) {
      toast.error(toApiError(error).message || "Could not revoke the link.")
    } finally {
      setWorking(false)
    }
  }

  async function copy() {
    if (!share) return
    try {
      await navigator.clipboard.writeText(share.url)
      setCopied(true)
      toast.success("Link copied.")
    } catch {
      toast.error("Copy failed. Select the link and copy it.")
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-primary">Share report</p>
          <DialogTitle>Share {agentName}&apos;s report</DialogTitle>
          <p className="text-sm text-muted-foreground">
            Anyone with the link can read this report. It is read-only, expires in 30 days, and never shows your
            objective, email or internal ids.
          </p>
        </DialogHeader>

        {loading ? (
          <div className="space-y-2">
            <Skeleton className="h-10" />
            <Skeleton className="h-10" />
          </div>
        ) : share ? (
          <div className="space-y-3">
            <div className="rounded-xl border border-border bg-muted/30 p-3">
              <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Link</p>
              <p className="mt-1 break-all font-mono text-xs">{share.url}</p>
              <p className="mt-2 text-[11px] text-muted-foreground">Expires {formatTimestamp(share.expiresAt)}.</p>
            </div>
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="outline" size="sm" onClick={revoke} disabled={working}>
                Revoke
              </Button>
              <Button size="sm" onClick={copy}>
                {copied ? <Check className="mr-1.5 size-3.5" /> : <Copy className="mr-1.5 size-3.5" />}
                {copied ? "Copied" : "Copy link"}
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">No live link for this report.</p>
            <div className="flex justify-end">
              <Button size="sm" onClick={create} disabled={working}>
                {working ? <Loader2 className="mr-1.5 size-3.5 animate-spin" /> : <Share2 className="mr-1.5 size-3.5" />}
                Create link
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}

const SELECT_CLASS =
  "w-full rounded-lg border border-border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"

function CompareRunsDialog({
  open,
  onOpenChange,
  runs,
  initialAfterId,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  runs: AgentRunView[]
  initialAfterId?: string
}) {
  const completed = useMemo(() => runs.filter((run) => run.report), [runs])
  const [afterId, setAfterId] = useState("")
  const [beforeId, setBeforeId] = useState("")

  useEffect(() => {
    if (!open) return
    const after = completed.find((run) => run.id === initialAfterId) ?? completed[0]
    const before = completed.find((run) => run.id !== after?.id)
    setAfterId(after?.id ?? "")
    setBeforeId(before?.id ?? "")
  }, [open, completed, initialAfterId])

  const after = completed.find((run) => run.id === afterId)
  const before = completed.find((run) => run.id === beforeId)
  const comparison = useMemo(() => {
    if (!after?.report) return null
    return compareAgentRuns(
      before?.report ? { id: before.id, report: before.report } : null,
      { id: after.id, report: after.report },
    )
  }, [before, after])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-primary">Run comparison</p>
          <DialogTitle>Compare two reports</DialogTitle>
          <p className="text-sm text-muted-foreground">
            A finding is matched by its title. A changed severity or detail counts as changed, not new.
          </p>
        </DialogHeader>

        {completed.length < 2 ? (
          <p className="text-sm text-muted-foreground">Two completed reports are needed to compare.</p>
        ) : (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label className="mb-1.5 block">Earlier report</Label>
                <select value={beforeId} onChange={(event) => setBeforeId(event.target.value)} className={SELECT_CLASS}>
                  <option value="">No earlier report</option>
                  {completed
                    .filter((run) => run.id !== afterId)
                    .map((run) => (
                      <option key={run.id} value={run.id}>
                        {formatTimestamp(run.createdAt)}
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <Label className="mb-1.5 block">Later report</Label>
                <select value={afterId} onChange={(event) => setAfterId(event.target.value)} className={SELECT_CLASS}>
                  {completed.map((run) => (
                    <option key={run.id} value={run.id}>
                      {formatTimestamp(run.createdAt)}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            {comparison ? <ComparisonView comparison={comparison} /> : null}
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}

function ComparisonView({ comparison }: { comparison: ReturnType<typeof compareAgentRuns> }) {
  const tiles = [
    { label: "New findings", value: comparison.newFindings.length, tone: "text-rose-600" },
    { label: "Resolved", value: comparison.resolvedFindings.length, tone: "text-emerald-600" },
    {
      label: "Still open",
      value: comparison.persistingFindings.length + comparison.changedFindings.length,
      tone: "text-foreground",
    },
  ]

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-2">
        {tiles.map((tile) => (
          <div key={tile.label} className="rounded-xl border border-border bg-muted/20 p-3">
            <p className="text-[11px] text-muted-foreground">{tile.label}</p>
            <p className={`mt-1 text-lg font-semibold ${tile.tone}`}>{tile.value}</p>
          </div>
        ))}
      </div>

      {comparison.newFindings.length > 0 ? (
        <FindingList title="New findings" findings={comparison.newFindings} />
      ) : null}

      {comparison.changedFindings.length > 0 ? (
        <div>
          <p className="mb-2 text-sm font-medium">Changed</p>
          <ul className="space-y-2">
            {comparison.changedFindings.map(({ before, after }, index) => (
              <li key={`${after.title}-${index}`} className="rounded-xl border border-border bg-card p-3">
                <p className="text-sm font-medium">{after.title}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {before.severity} → {after.severity}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">{after.detail}</p>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {comparison.resolvedFindings.length > 0 ? (
        <FindingList title="Resolved" findings={comparison.resolvedFindings} resolved />
      ) : null}

      {comparison.persistingFindings.length > 0 ? (
        <FindingList title="Still open" findings={comparison.persistingFindings} />
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <p className="mb-2 text-sm font-medium">New next steps</p>
          {comparison.newActions.length === 0 ? (
            <p className="text-xs text-muted-foreground">None.</p>
          ) : (
            <ul className="space-y-1 text-sm">
              {comparison.newActions.map((action, index) => (
                <li key={`${action.title}-${index}`}>• {action.title}</li>
              ))}
            </ul>
          )}
        </div>
        <div>
          <p className="mb-2 text-sm font-medium">Dropped next steps</p>
          {comparison.removedActions.length === 0 ? (
            <p className="text-xs text-muted-foreground">None.</p>
          ) : (
            <ul className="space-y-1 text-sm">
              {comparison.removedActions.map((action, index) => (
                <li key={`${action.title}-${index}`}>• {action.title}</li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  )
}

function FindingList({
  title,
  findings,
  resolved,
}: {
  title: string
  findings: AgentReport["findings"]
  resolved?: boolean
}) {
  return (
    <div>
      <p className="mb-2 text-sm font-medium">{title}</p>
      <ul className="space-y-2">
        {findings.map((finding, index) => (
          <li key={`${finding.title}-${index}`} className="rounded-xl border border-border bg-card p-3">
            <p className={`text-sm font-medium ${resolved ? "text-muted-foreground line-through" : ""}`}>
              {finding.title}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">{finding.detail}</p>
          </li>
        ))}
      </ul>
    </div>
  )
}
