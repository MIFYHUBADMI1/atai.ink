"use client"

import { useCallback, useMemo, useState, type ReactNode } from "react"
import Link from "next/link"
import {
  ArrowRight,
  CheckCircle2,
  Compass,
  Globe,
  Building2,
  Lightbulb,
  MessageSquare,
  Sparkles,
} from "lucide-react"
import { BusinessLogo } from "@/components/connected-business/business-logo"
import { FirstMission } from "@/components/onboarding/first-mission"
import { ActivationEmpty } from "@/components/onboarding/activation-empty"
import { ProjectThumbnail } from "@/components/project-thumbnail"
import { GitHubIcon } from "@/components/github-icon"
import { Skeleton } from "@/components/ui/skeleton"
import { buttonVariants } from "@/components/ui/button"
import { CofounderLauncherInline } from "@/components/cofounder/cofounder-launcher"
import { PortfolioPanel } from "@/components/dashboard/portfolio-panel"
import { AnalyticsSummaryPanel } from "@/components/dashboard/analytics-summary-panel"
import { AgentReportsCard } from "@/components/dashboard/agent-reports-card"
import { relativeTime } from "@/lib/client/format"
import {
  useBusinessAccess,
  useBusinesses,
  useProjectActivity,
  useProjects,
  useSession,
  type ActivityEvent,
  type PortfolioBusinessRow,
} from "@/lib/client/api"
import {
  filterMeaningfulActivity,
  getJourneyProgress,
  greetingForHour,
  interpretProjectState,
  type ActionSeverity,
  isNoisyActivityMessage,
  selectActiveProject,
  type JourneyStage,
} from "@/lib/dashboard/view-model"
import type { ProjectMode, ProjectSummary } from "@/lib/types/project"
import { compact } from "@/components/finances/project-finances-view"
import { cn } from "@/lib/utils"

const JOURNEY: { id: JourneyStage; label: string }[] = [
  { id: "vision", label: "Vision" },
  { id: "plan", label: "Plan" },
  { id: "build", label: "Build" },
  { id: "launch", label: "Launch" },
  { id: "grow", label: "Grow" },
]

const MODE_LABEL: Record<ProjectMode, string> = {
  scratch: "Idea",
  website: "Website reference",
  github: "GitHub",
}

function severityClass(severity: ActionSeverity): string {
  switch (severity) {
    case "error":
      return "border-destructive/30 bg-destructive/5"
    case "warning":
      return "border-amber-500/30 bg-amber-500/5"
    case "success":
      return "border-emerald-500/25 bg-emerald-500/5"
    default:
      return "border-border bg-card"
  }
}

export function DashboardCommandCenter() {
  const { session, error: sessionError } = useSession()
  const { projects, isLoading: projectsLoading, error: projectsError } = useProjects()
  // Per-business runtime usage lifted from the portfolio panel so each row in
  // "Your businesses" carries its own credit/call tag — no separate breakdown box.
  const [usageByProject, setUsageByProject] = useState<Map<string, { credits: number; calls: number }> | undefined>(undefined)
  const handleUsageLoaded = useCallback((rows: PortfolioBusinessRow[]) => {
    setUsageByProject(() => new Map(rows.map((r) => [r.projectId, { credits: r.creditsCharged, calls: r.requests }])))
  }, [])
  const firstName = session?.user.name?.trim().split(/\s+/)[0] || "there"
  const greeting = greetingForHour(new Date().getHours())
  const active = selectActiveProject(projects)

  const showEmpty =
    !projectsLoading &&
    projects.length === 0 &&
    Boolean(session?.user.onboarding?.dismissedAt) &&
    !session?.user.onboarding?.completedAt
  const showStart = !projectsLoading && projects.length === 0 && !showEmpty

  if (!session) {
    return (
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8 lg:px-8">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-40 w-full rounded-2xl" />
        <div className="grid gap-4 md:grid-cols-2">
          <Skeleton className="h-36 rounded-2xl" />
          <Skeleton className="h-36 rounded-2xl" />
        </div>
      </div>
    )
  }

  return (
    <>
      <FirstMission />
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 sm:py-8 lg:px-8">
        <header data-atai-tour="dashboard-overview" className="flex flex-col gap-1">
          <p className="text-sm text-muted-foreground">
            {greeting}, {firstName}.
          </p>
          <h2 className="text-xl font-semibold tracking-tight sm:text-2xl">Here's where your business stands.</h2>
        </header>

        <CofounderLauncherInline />

        <ConnectedBusinessesCard start={showStart ? <DashboardStartPanel /> : undefined} />

        {sessionError || projectsError ? (
          <div className="rounded-2xl border border-destructive/30 bg-destructive/5 p-4 text-sm">
            <p className="font-medium">We couldn't load your workspace.</p>
            <p className="mt-1 text-muted-foreground">
              {(sessionError ?? projectsError)?.message || "Check your connection and refresh the page."}
            </p>
          </div>
        ) : null}

        {projectsLoading && projects.length === 0 ? (
          <Skeleton className="h-40 w-full rounded-2xl" />
        ) : null}

        {showEmpty ? <ActivationEmpty /> : null}


        {active ? (
          <ResumeHeroCard
            project={active}
            askHref={`/project/${active.id}/collaborate`}
          />
        ) : null}

        {projects.length > 0 ? <BusinessesList projects={projects} usageByProject={usageByProject} /> : null}

        {projects.length > 0 ? (
          <div className="grid gap-4 lg:grid-cols-2">
            {active ? <ActivityPanel project={active} /> : null}
            <AiTeamCard project={active} />
          </div>
        ) : null}

        {projects.length > 0 ? <AnalyticsSummaryPanel /> : null}

        {projects.length > 0 ? <AgentReportsCard /> : null}

        <PortfolioPanel onUsageLoaded={handleUsageLoaded} />

        <UtilityStrip
          available={session.credits.available}
          balance={session.credits.balance}
          allowance={session.credits.allowance}
          emailVerified={session.user.emailVerified}
        />
      </div>
    </>
  )
}

const BUSINESS_STATUS_LABEL: Record<string, string> = {
  draft: "Draft",
  active: "Active",
  suspended: "Suspended",
  archived: "Archived",
}

/**
 * Connected businesses, plus the start journey on an empty dashboard. The
 * two-column shape mirrors `CofounderLauncherInline`, so the dashboard reads as
 * one connected surface instead of a stack of unrelated empty cards.
 */
export function ConnectedBusinessesCard({ start }: { start?: ReactNode } = {}) {
  const { enabled } = useBusinessAccess()
  const { businesses, isLoading, error, refresh } = useBusinesses()

  // A closed rollout removes the connected-business surface, not the start
  // journey. Keep the start half visible when the parent asked for it.
  if (!enabled) {
    return start ? (
      <section data-atai-tour="dashboard-connected-business" className="rounded-2xl border border-border bg-card p-5">
        <div className="max-w-2xl">{start}</div>
      </section>
    ) : null
  }

  // "Open workspace" must open a workspace. With one business that is that
  // business; with several there is no single workspace, so the action is the
  // portfolio it actually leads to. With none, the empty state owns the CTA.
  const single = !isLoading && businesses.length === 1 ? businesses[0] : null
  const headerAction = single
    ? { href: `/business/${single.id}`, label: "Open workspace" }
    : !isLoading && businesses.length > 1
      ? { href: "/projects", label: "All businesses" }
      : null

  return (
    <section
      data-atai-tour="dashboard-connected-business"
      className="rounded-2xl border border-border bg-card p-5"
    >
      <div className={cn("flex flex-col", start && "gap-5 lg:flex-row lg:items-stretch lg:gap-6")}>
        <div className={cn("min-w-0", start ? "lg:w-[65%]" : "w-full")}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex min-w-0 items-start gap-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-primary/15 text-primary">
                <Building2 className="size-4" aria-hidden />
              </span>
              <div className="min-w-0">
                <p className="font-semibold tracking-tight">Connected businesses</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  The businesses you already run. Atai reads them and connects their apps — nothing is rebuilt or
                  moved.
                </p>
              </div>
            </div>
            {headerAction ? (
              <Link
                href={headerAction.href}
                className={cn(buttonVariants({ variant: "outline", size: "sm" }), "shrink-0 rounded-full")}
              >
                <Building2 className="size-3.5" />
                {headerAction.label}
              </Link>
            ) : null}
          </div>

          {isLoading ? (
            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              <Skeleton className="h-14 rounded-xl" />
              <Skeleton className="h-14 rounded-xl" />
            </div>
          ) : error && businesses.length === 0 ? (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3">
              <div className="min-w-0">
                <p className="text-sm font-medium">We couldn't load your connected businesses.</p>
                <p className="mt-0.5 truncate text-xs text-muted-foreground">{error.message}</p>
              </div>
              <button
                type="button"
                onClick={() => void refresh()}
                className={cn(buttonVariants({ variant: "outline", size: "sm" }), "shrink-0 rounded-full")}
              >
                Try again
              </button>
            </div>
          ) : businesses.length === 0 ? (
            <div
              className={cn(
                "mt-4 flex flex-wrap items-center justify-between gap-3",
                !start && "rounded-xl border border-dashed border-border px-4 py-3",
              )}
            >
              <p className="text-sm text-muted-foreground">No connected businesses yet.</p>
              <Link href="/new/existing" className={cn(buttonVariants({ size: "sm" }), "rounded-full")}>
                <Sparkles className="size-3.5" />
                Connect a business
              </Link>
            </div>
          ) : (
            <ul className="mt-4 grid gap-2 sm:grid-cols-2">
              {businesses.map((business) => (
                <li key={business.id}>
                  <Link
                    href={`/business/${business.id}`}
                    className="flex items-center justify-between gap-3 rounded-xl border border-border bg-background px-4 py-3 transition-colors hover:border-primary/30 hover:bg-accent/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      {business.logoUrl ? (
                        <BusinessLogo name={business.name} logoUrl={business.logoUrl} className="size-4 rounded-md" />
                      ) : (
                        <Building2 className="size-4 shrink-0 text-primary" />
                      )}
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium">{business.name}</span>
                        {business.description ? (
                          <span className="block truncate text-xs text-muted-foreground">{business.description}</span>
                        ) : null}
                        <span className="block truncate font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                          {BUSINESS_STATUS_LABEL[business.status] ?? business.status}
                        </span>
                      </span>
                    </span>
                    <ArrowRight className="size-3.5 shrink-0 text-muted-foreground" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>

        {start ? <div className="mx-2 hidden w-px self-stretch bg-border/80 lg:block" /> : null}

        {start ? (
          <div className="min-w-0 border-t border-border/80 pt-5 lg:w-[35%] lg:shrink-0 lg:border-t-0 lg:pt-0">
            {start}
          </div>
        ) : null}
      </div>
    </section>
  )
}

/**
 * The right half of the empty dashboard: the ways a founder starts that are
 * not "connect a business I already run". The connect action stays with the
 * Connected businesses half so the two journeys never compete for one button.
 */
export function DashboardStartPanel() {
  return (
    <div className="min-w-0">
      <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Start</p>
      <h3 className="mt-1 text-lg font-semibold tracking-tight">Let's build something real.</h3>
      <p className="mt-1 text-sm leading-6 text-muted-foreground">
        Tell Atai what you're building. We'll help turn the idea into a plan and a working product.
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Link href="/new/idea" className={cn(buttonVariants({ size: "sm" }), "rounded-full")}>
          <Lightbulb className="size-3.5" />
          Start with an idea
        </Link>
        <Link href="/new/website" className={cn(buttonVariants({ variant: "outline", size: "sm" }), "rounded-full")}>
          <Globe className="size-3.5" />
          Use a website
        </Link>
        <Link href="/new/github" className={cn(buttonVariants({ variant: "outline", size: "sm" }), "rounded-full")}>
          <GitHubIcon className="size-3.5" />
          Continue from GitHub
        </Link>
      </div>
    </div>
  )
}

/**
 * Hero resume card — merges "Continue where you left off" and "Your Journey"
 * into one block. The 5-step progress stepper lives in a bottom strip inside
 * the same card, directly above the quick project tabs, so the founder sees
 * status, next action, and trajectory without scrolling past duplicate lists.
 */
function ResumeHeroCard({ project, askHref }: { project: ProjectSummary; askHref: string }) {
  const status = interpretProjectState(project.state, project.id)
  const reached = new Set(getJourneyProgress(project.state))
  const current = status.journeyStage
  return (
    <section data-atai-tour="dashboard-actions" className={cn("overflow-hidden rounded-2xl border p-0", severityClass(status.severity))}>
      <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-start sm:justify-between sm:p-6">
        <div className="min-w-0">
          <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-muted-foreground">
            Continue where you left off
          </p>
          <h3 className="mt-2 text-xl font-semibold tracking-tight">{status.headline}</h3>
          <p className="mt-1 text-sm text-muted-foreground">{status.description}</p>
          <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
            <span className="font-medium">{project.name}</span>
            <span className="text-muted-foreground">·</span>
            <span className="text-muted-foreground">{MODE_LABEL[project.mode]}</span>
            <span className="text-muted-foreground">·</span>
            <span>{status.founderLabel}</span>
            <span className="text-muted-foreground">· updated {relativeTime(project.updatedAt)}</span>
          </div>
        </div>
        <div className="flex shrink-0 flex-col gap-2 sm:items-end">
          <Link href={status.primaryAction.href} className={cn(buttonVariants({ size: "lg" }))}>
            {status.primaryAction.label}
            <ArrowRight className="size-4" />
          </Link>
          {status.secondaryAction ? (
            <Link href={status.secondaryAction.href} className={cn(buttonVariants({ variant: "ghost" }))}>
              {status.secondaryAction.label}
            </Link>
          ) : (
            <Link href={askHref} className={cn(buttonVariants({ variant: "ghost" }))}>
              Ask Atai
            </Link>
          )}
        </div>
      </div>
      <div data-atai-tour="dashboard-journey" className="border-t border-border/70 px-5 pt-3 sm:px-6">
        <ol className="flex flex-wrap items-center gap-2" aria-label={`Journey for ${project.name}`}>
          {JOURNEY.map((stage, i) => {
            const done = reached.has(stage.id) && stage.id !== current
            const activeStep = stage.id === current
            return (
              <li key={stage.id} className="flex items-center gap-2">
                {i > 0 ? <span className="text-muted-foreground" aria-hidden>→</span> : null}
                <span
                  className={cn(
                    "rounded-full border px-2.5 py-1 text-xs",
                    activeStep && "border-primary bg-primary/10 text-foreground",
                    done && "border-emerald-500/30 bg-emerald-500/10 text-foreground",
                    !done && !activeStep && "border-border text-muted-foreground",
                  )}
                >
                  {done ? <CheckCircle2 className="mr-1 inline size-3" /> : null}
                  {stage.label}
                </span>
              </li>
            )
          })}
        </ol>
      </div>
      <nav className="flex flex-wrap gap-2 border-t border-border/70 px-5 py-3 sm:px-6" aria-label="Project">
        {[
          { href: `/project/${project.id}`, label: "Overview" },
          { href: `/project/${project.id}/plan`, label: "Plan" },
          { href: `/project/${project.id}/collaborate`, label: "Collaborate" },
          { href: `/project/${project.id}`, label: "Build" },
          { href: `/project/${project.id}/database`, label: "Data" },
          { href: `/project/${project.id}/runtime`, label: "Runtime" },
        ].map((item) => (
          <Link
            key={item.label}
            href={item.href}
            className="rounded-full border border-border px-2.5 py-1 text-xs text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {item.label}
          </Link>
        ))}
      </nav>
    </section>
  )
}

/**
 * Compact activity bar — the dashboard summary shows only the latest 3 real
 * milestones (raw validation errors are filtered out in the view model) and
 * expands on demand via "View all activity". Full history stays on the project
 * page; this card never re-prints system noise.
 */
function ActivityPanel({ project }: { project: ProjectSummary }) {
  const isBuilding = project.state === "building" || project.state === "analyzing" || project.state === "deploying"
  const { events, isLoading, error } = useProjectActivity(project.id, isBuilding)
  const [expanded, setExpanded] = useState(false)
  const items = useMemo(() => {
    const list = Array.isArray(events) ? events : []
    return filterMeaningfulActivity(list as ActivityEvent[], project, expanded ? 8 : 3)
  }, [events, project, expanded])
  // True when the raw log holds more meaningful entries than the compact feed shows.
  const hasMore = useMemo(() => {
    const list = Array.isArray(events) ? (events as ActivityEvent[]) : []
    return list.some((event) => !isNoisyActivityMessage(event.message)) && items.length >= 3
  }, [events, items.length])

  return (
    <section className="rounded-2xl border border-border bg-card p-4 sm:p-5">
      <div className="flex items-center justify-between gap-3">
        <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-muted-foreground">What Atai did</p>
        <Link href={`/project/${project.id}`} className="inline-flex items-center gap-1 text-xs text-primary hover:underline">
          View all activity <ArrowRight className="size-3" aria-hidden />
        </Link>
      </div>
      {error ? (
        <p className="mt-3 text-sm text-muted-foreground">Activity isn't available right now.</p>
      ) : isLoading && items.length === 0 ? (
        <div className="mt-3 space-y-2">
          <Skeleton className="h-7" />
          <Skeleton className="h-7" />
        </div>
      ) : items.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">
          No recent activity for {project.name} yet. Atai will show meaningful updates here as work happens.
        </p>
      ) : (
        <>
          <ul className="mt-2 space-y-1.5">
            {items.map((item) => (
              <li key={item.id}>
                <Link href={item.href} className="flex items-baseline gap-2 rounded-lg px-1 py-1 hover:bg-accent/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">{relativeTime(item.at)}</span>
                  <span className="min-w-0 truncate text-sm">{item.title}</span>
                </Link>
              </li>
            ))}
          </ul>
          {hasMore ? (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="mt-2 inline-flex items-center gap-1 text-xs text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {expanded ? "Show less" : "View full activity"}
              <ArrowRight className={cn("size-3 transition-transform", expanded ? "-rotate-90" : "rotate-90")} aria-hidden />
            </button>
          ) : null}
        </>
      )}
    </section>
  )
}

/**
 * Compact team status — one horizontal chip per agent with a live dot, derived
 * from the same persisted project state as the rest of the dashboard. No tall
 * text blocks; Ask Atai stays the prominent action.
 */
function AiTeamCard({ project }: { project: ProjectSummary | null }) {
  const ask = project ? `/project/${project.id}/collaborate` : "/new"
  const build = project ? `/project/${project.id}` : "/new"

  // Derive each agent's live status from the persisted project state —
  // same server truth the rest of the dashboard uses. No invented metrics.
  const state = project?.state
  const cofounder: { tone: "live" | "ready" | "standby"; label: string } =
    !project ? { tone: "standby", label: "Start a business to meet your AI team" }
    : state === "created" || state === "pending_plan" || state === "analyzing" || state === "analysis_complete" || state === "specification_ready"
      ? { tone: "live", label: "Preparing your first plan" }
      : state === "plan_ready"
        ? { tone: "ready", label: "Ready for review" }
        : state === "awaiting_build_confirmation"
          ? { tone: "ready", label: "Standing by to confirm the build" }
          : { tone: "ready", label: "Ready — pick up where you left off" }
  const builder: { tone: "live" | "ready" | "standby"; label: string } | null =
    !project ? null
    : state === "building" || state === "deploying"
      ? { tone: "live", label: "Building now" }
      : state === "build_failed" || state === "deployment_failed"
        ? { tone: "ready", label: "Needs attention" }
        : state === "build_complete" || state === "ready" || state === "deployed"
          ? { tone: "ready", label: "Delivered" }
          : { tone: "standby", label: "Waiting for the plan" }

  const dotClass = (tone: "live" | "ready" | "standby") =>
    tone === "live" ? "bg-emerald-500 animate-pulse" : tone === "ready" ? "bg-amber-500" : "bg-muted-foreground/50"

  return (
    <section className="flex flex-col rounded-2xl border border-border bg-card p-4 sm:p-5">
      <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-muted-foreground">Atai AI team</p>
      <ul className="mt-3 flex flex-col gap-2">
        <li className="flex items-center justify-between gap-3 rounded-xl border border-border bg-background/40 px-3 py-2">
          <span className="flex min-w-0 items-center gap-2 text-sm font-medium">
            <Sparkles className="size-3.5 shrink-0 text-primary" aria-hidden />
            AI Co-Founder
          </span>
          <span className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
            <span className={cn("size-1.5 rounded-full", dotClass(cofounder.tone))} aria-hidden />
            {cofounder.label}
          </span>
        </li>
        {builder ? (
          <li className="flex items-center justify-between gap-3 rounded-xl border border-border bg-background/40 px-3 py-2">
            <span className="flex min-w-0 items-center gap-2 text-sm font-medium">
              <Building2 className="size-3.5 shrink-0 text-primary" aria-hidden />
              Build Agent
            </span>
            <span className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
              <span className={cn("size-1.5 rounded-full", dotClass(builder.tone))} aria-hidden />
              {builder.label}
            </span>
          </li>
        ) : null}
      </ul>
      <div className="mt-auto flex flex-wrap gap-2 pt-4">
        <Link href={ask} className={cn(buttonVariants())}>
          <MessageSquare className="size-4" />
          Ask Atai
        </Link>
        <Link href={build} className={cn(buttonVariants({ variant: "outline" }))}>
          View AI work
        </Link>
      </div>
    </section>
  )
}

const ACTION_NEEDED_STATES = new Set<ProjectSummary["state"]>([
  "plan_ready",
  "specification_ready",
  "awaiting_build_confirmation",
  "analysis_failed",
  "plan_failed",
  "build_failed",
  "deployment_failed",
])

/**
 * Unified "Your businesses & action queue" — the attention list and the credit
 * breakdown are folded into each row: an inline status pill (amber when the
 * business needs the founder, slate otherwise), subtle usage stats, and a
 * single primary action. One place to scan every business, no duplicates.
 */
function BusinessesList({
  projects,
  usageByProject,
}: {
  projects: ProjectSummary[]
  usageByProject?: Map<string, { credits: number; calls: number }>
}) {
  const rows = [...projects].sort((a, b) => {
    const aa = ACTION_NEEDED_STATES.has(a.state) ? 0 : 1
    const bb = ACTION_NEEDED_STATES.has(b.state) ? 0 : 1
    if (aa !== bb) return aa - bb
    return b.updatedAt - a.updatedAt
  }).slice(0, 8)
  return (
    <section>
      <div className="mb-3 flex items-center justify-between">
        <h3 className="font-mono text-[11px] uppercase tracking-[0.16em] text-muted-foreground">Your businesses &amp; action queue</h3>
        <Link href="/projects" className="inline-flex items-center gap-1 text-xs text-primary hover:underline">
          View all businesses <ArrowRight className="size-3" />
        </Link>
      </div>
      <ul className="divide-y divide-border rounded-2xl border border-border bg-card">
        {rows.map((project) => {
          const status = interpretProjectState(project.state, project.id)
          const needsAction = ACTION_NEEDED_STATES.has(project.state)
          const usage = usageByProject?.get(project.id)
          return (
            <li key={project.id} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 items-center gap-3">
                <ProjectThumbnail
                  src={project.thumbnailUrl}
                  alt=""
                  className="size-10 shrink-0 rounded-lg object-cover object-top"
                  fallback={
                    <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-muted text-xs font-medium text-muted-foreground">
                      {project.name.slice(0, 1).toUpperCase()}
                    </span>
                  }
                />
                <div className="min-w-0">
                  <p className="truncate font-medium">{project.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {MODE_LABEL[project.mode]} · updated {relativeTime(project.updatedAt)}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2 sm:justify-end">
                <span
                  className={cn(
                    "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs",
                    needsAction ? "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400" : "border-border bg-muted/40 text-muted-foreground",
                  )}
                >
                  {status.founderLabel}
                </span>
                {usage ? (
                  <span className="shrink-0 font-mono text-[11px] tabular-nums text-muted-foreground/80">
                    {compact(usage.credits)} credits · {compact(usage.calls)} call{usage.calls === 1 ? "" : "s"}
                  </span>
                ) : null}
                <Link href={status.primaryAction.href} className={cn(buttonVariants({ size: "sm", variant: needsAction ? "default" : "outline" }))}>
                  {status.primaryAction.label}
                </Link>
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/**
 * Compact footer strip — replaces the old 4-card grid (and the duplicate
 * Shape Atai card, which lives in the header launcher) with one 3-column row:
 * usage at a glance, discover, and a slightly accented referral conversion
 * booster. Same routes, same numbers, a fraction of the vertical height.
 */
function UtilityStrip({
  available,
  balance,
  allowance,
  emailVerified,
}: {
  available: number
  balance: number
  allowance: number
  emailVerified: boolean
}) {
  // Spend down the plan's fixed monthly pool, not the live balance (which
  // would read 100% forever); without a plan the wallet balance is the pool.
  const pool = allowance > 0 ? allowance : balance
  const remaining = pool > 0 ? Math.min(100, Math.round((available / pool) * 100)) : 0

  return (
    <section className="grid gap-3 sm:grid-cols-3" aria-label="Account utilities">
      <div className="rounded-xl border border-border bg-card p-4">
        <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-muted-foreground">Atai usage</p>
        {!emailVerified && balance === 0 ? (
          <>
            <p className="mt-2 text-sm">Verify your email to see credits.</p>
            <Link href="/settings/profile" className="mt-1 inline-flex text-xs text-primary hover:underline">
              Verify
            </Link>
          </>
        ) : (
          <>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
              <div className="h-full bg-primary" style={{ width: `${remaining}%` }} />
            </div>
            <p className="mt-1.5 text-xs tabular-nums text-muted-foreground">
              {available.toLocaleString()} credits available · {remaining}%
            </p>
            <Link href="/settings/billing" className="mt-1 inline-flex items-center gap-1 text-xs text-primary hover:underline">
              Manage usage <ArrowRight className="size-3" aria-hidden />
            </Link>
          </>
        )}
      </div>

      <div className="flex flex-col justify-start rounded-xl border border-border bg-card p-4">
        <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-muted-foreground">Discover</p>
        <p className="mt-2 text-sm text-muted-foreground">See what other founders are building.</p>
        <Link href="/explore" className="mt-1 inline-flex items-center gap-1 text-xs text-primary hover:underline">
          <Compass className="size-3.5" aria-hidden /> Explore
        </Link>
      </div>

      <div className="flex flex-col justify-start rounded-xl border border-blue-200/70 bg-blue-50/40 p-4 dark:border-blue-500/30 dark:bg-blue-500/5">
        <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-muted-foreground">Refer a founder</p>
        <p className="mt-2 text-sm">Earn free Atai credits when founders join.</p>
        <Link href="/referrals" className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
          <Sparkles className="size-3.5" aria-hidden /> Open referrals
        </Link>
      </div>
    </section>
  )
}
