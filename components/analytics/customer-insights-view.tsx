import Link from "next/link"
import {
  AlertTriangle,
  BarChart3,
  Check,
  ChevronRight,
  Clock,
  Copy,
  Download,
  Flame,
  Gauge,
  Mail,
  MessageSquare,
  MousePointerClick,
  RefreshCw,
  Repeat2,
  ShieldAlert,
  Sparkles,
  Target,
  Trash2,
  UserMinus,
  UserPlus,
  Users,
  X,
  Zap,
} from "lucide-react"

import { Chip, type ChipTone } from "@/components/connected-business/page-ui"
import { buttonVariants } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { formatNumber, formatTimestamp } from "@/lib/client/format"
import {
  CUSTOMER_MIN_SAMPLE,
  type CustomerCohortRow,
  CustomerInsight,
  CustomerInsightSegment,
  CustomerInsightTab,
  CustomerInsightTone,
  CustomerInsights,
  CustomerInsightWindow,
  CustomerPerson,
  CustomerPersonTimeline,
  CustomerSegmentKey,
} from "@/lib/analytics/product/customer-insights"

const WINDOWS: Array<{ value: CustomerInsightWindow; label: string }> = [
  { value: 7, label: "Last 7 days" },
  { value: 30, label: "Last 30 days" },
  { value: 90, label: "Last 90 days" },
  { value: "all", label: "All time" },
]

const SEGMENTS: Array<{ value: CustomerInsightSegment; label: string }> = [
  { value: "all", label: "All users" },
  { value: "new", label: "New signups" },
  { value: "power", label: "Power users" },
  { value: "at_risk", label: "At-risk / churning" },
  { value: "unactivated", label: "Window shoppers" },
]

const TABS: Array<{ value: CustomerInsightTab; label: string }> = [
  { value: "overview", label: "Overview & health" },
  { value: "cohorts", label: "Cohort retention" },
  { value: "diagnostics", label: "Actionable diagnostics" },
]

const SEGMENT_TONE: Record<CustomerSegmentKey, ChipTone> = {
  new: "primary",
  champions: "success",
  slipping: "danger",
  unactivated: "warning",
  casual: "muted",
}

const KPI_ICON_TONE: Record<ChipTone, string> = {
  muted: "text-muted-foreground",
  primary: "text-primary",
  success: "text-emerald-600 dark:text-emerald-400",
  warning: "text-amber-600 dark:text-amber-400",
  danger: "text-rose-600 dark:text-rose-400",
}

const TONE_STYLES: Record<CustomerInsightTone, { box: string; icon: string; label: string }> = {
  critical: { box: "border-rose-500/25 bg-rose-500/5", icon: "text-rose-600 dark:text-rose-400", label: "Critical" },
  warning: { box: "border-amber-500/25 bg-amber-500/5", icon: "text-amber-600 dark:text-amber-400", label: "Watch" },
  positive: { box: "border-emerald-500/25 bg-emerald-500/5", icon: "text-emerald-600 dark:text-emerald-400", label: "Opportunity" },
  info: { box: "border-sky-500/25 bg-sky-500/5", icon: "text-sky-600 dark:text-sky-400", label: "Note" },
}

function percent(value: number | null | undefined, digits = 0): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—"
  return `${(value * 100).toFixed(digits)}%`
}

function dayLabel(days: number): string {
  if (days <= 0) return "Today"
  if (days === 1) return "Yesterday"
  return `${days} days ago`
}

function shortId(value: string): string {
  if (value.length <= 24) return value
  return `${value.slice(0, 12)}…${value.slice(-6)}`
}

function personIdsFor(data: CustomerInsights, segment: CustomerInsightSegment): CustomerPerson[] {
  if (segment === "new") return data.peopleBySegment.new
  if (segment === "power") return data.peopleBySegment.champions
  if (segment === "at_risk") return data.peopleBySegment.slipping
  if (segment === "unactivated") return data.peopleBySegment.unactivated
  return (Object.keys(data.peopleBySegment) as CustomerSegmentKey[])
    .flatMap((key) => data.peopleBySegment[key])
    .sort((a, b) => b.lastSeenAt - a.lastSeenAt)
}

function peopleForSegment(data: CustomerInsights, segment: CustomerInsightSegment): CustomerPerson[] {
  return personIdsFor(data, segment).slice(0, 50)
}

function segmentForFilter(segment: CustomerInsightSegment): CustomerSegmentKey | null {
  if (segment === "new") return "new"
  if (segment === "power") return "champions"
  if (segment === "at_risk") return "slipping"
  if (segment === "unactivated") return "unactivated"
  return null
}

function heatClass(value: number | null): string {
  if (value === null) return "bg-muted/30 text-muted-foreground"
  const pctValue = value * 100
  if (pctValue >= 70) return "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300"
  if (pctValue >= 40) return "bg-amber-500/15 text-amber-700 dark:text-amber-300"
  if (pctValue >= 15) return "bg-orange-500/15 text-orange-700 dark:text-orange-300"
  return "bg-rose-500/15 text-rose-700 dark:text-rose-300"
}

export interface CustomerInsightsViewProps {
  data: CustomerInsights | null
  window: CustomerInsightWindow
  segment: CustomerInsightSegment
  tab: CustomerInsightTab
  loading: boolean
  error: string | null
  personKey: string | null
  timeline: CustomerPersonTimeline | null
  timelineLoading: boolean
  timelineError: string | null
  exportHref: string
  atRiskExportHref: string
  cofounderHref: (prompt: string) => string
  onWindow: (value: CustomerInsightWindow) => void
  onSegment: (value: CustomerInsightSegment) => void
  onTab: (value: CustomerInsightTab) => void
  onRefresh: () => void
  onPerson: (key: string) => void
  onClosePerson: () => void
  onCopyAtRisk: () => void
  onCopyMessage: () => void
  onClose?: () => void
}

export function CustomerInsightsView({
  data,
  window,
  segment,
  tab,
  loading,
  error,
  personKey,
  timeline,
  timelineLoading,
  timelineError,
  exportHref,
  atRiskExportHref,
  cofounderHref,
  onWindow,
  onSegment,
  onTab,
  onRefresh,
  onPerson,
  onClosePerson,
  onCopyAtRisk,
  onCopyMessage,
  onClose,
}: CustomerInsightsViewProps) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-border/70 px-4 py-4 pr-12 sm:px-6">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="grid size-9 place-items-center rounded-xl bg-primary/10 text-primary ring-1 ring-primary/15">
              <Users className="size-4" aria-hidden />
            </span>
            <div className="min-w-0">
              <h2 className="text-lg font-semibold tracking-tight sm:text-xl">Customer insights</h2>
              <p className="mt-0.5 max-w-2xl text-sm leading-6 text-muted-foreground">
                Retention, activation and churn risk for the people behind the visits — not another page-view count.
              </p>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {data?.sampled ? <Chip tone="warning">Sampled read</Chip> : null}
          {data?.allTime ? <Chip tone="primary">All time · {data.windowDays}d retained</Chip> : null}
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1 text-xs font-medium transition-colors hover:bg-muted disabled:opacity-50"
          >
            <RefreshCw className={cn("size-3.5", loading && "animate-spin")} aria-hidden />
            {loading ? "Refreshing…" : "Refresh"}
          </button>
          {onClose ? (
            <button
              type="button"
              onClick={onClose}
              className="inline-flex size-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              aria-label="Close customer insights"
            >
              <X className="size-4" aria-hidden />
            </button>
          ) : null}
        </div>
      </header>

      <div className="flex flex-wrap items-center gap-2 border-b border-border/70 px-4 py-3 sm:px-6">
        <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Timeframe">
          {WINDOWS.map((item) => (
            <button
              key={String(item.value)}
              type="button"
              aria-pressed={window === item.value}
              onClick={() => onWindow(item.value)}
              className={cn(
                "rounded-full border px-2.5 py-1 text-xs font-medium transition-colors",
                window === item.value
                  ? "border-primary/40 bg-primary/10 text-primary"
                  : "border-border text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
        <span className="hidden h-4 w-px bg-border sm:block" aria-hidden />
        <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Customer segment">
          {SEGMENTS.map((item) => (
            <button
              key={item.value}
              type="button"
              aria-pressed={segment === item.value}
              onClick={() => onSegment(item.value)}
              className={cn(
                "rounded-full border px-2.5 py-1 text-xs font-medium transition-colors",
                segment === item.value
                  ? "border-primary/40 bg-primary/10 text-primary"
                  : "border-border text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <Link href={exportHref} className={buttonVariants({ variant: "outline", size: "sm" })}>
            <Download className="size-3.5" aria-hidden />
            Export list
          </Link>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col">
        <div className="border-b border-border/70 px-4 pt-3 sm:px-6">
          <div className="flex gap-1 overflow-x-auto" role="tablist" aria-label="Customer insights sections">
            {TABS.map((item) => (
              <button
                key={item.value}
                type="button"
                role="tab"
                id={`customer-insights-tab-${item.value}`}
                aria-selected={tab === item.value}
                aria-controls={`customer-insights-panel-${item.value}`}
                onClick={() => onTab(item.value)}
                className={cn(
                  "shrink-0 border-b-2 px-3 py-2 text-sm font-medium transition-colors",
                  tab === item.value
                    ? "border-primary text-foreground"
                    : "border-transparent text-muted-foreground hover:text-foreground",
                )}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <div
          id={`customer-insights-panel-${tab}`}
          role="tabpanel"
          aria-labelledby={`customer-insights-tab-${tab}`}
          className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5"
        >
          {error ? (
            <ErrorState message={error} onRetry={onRefresh} />
          ) : loading && !data ? (
            <LoadingState />
          ) : !data ? (
            <EmptyState />
          ) : data.health.activePeople === 0 ? (
            data.identity.unidentifiedEvents > 0 ? <NoPeopleState data={data} /> : <EmptyState />
          ) : tab === "overview" ? (
            <OverviewTab data={data} onSegment={onSegment} onTab={onTab} cofounderHref={cofounderHref} />
          ) : tab === "cohorts" ? (
            <CohortsTab data={data} cofounderHref={cofounderHref} />
          ) : (
            <DiagnosticsTab
              data={data}
              segment={segment}
              onSegment={onSegment}
              onPerson={onPerson}
              onCopyAtRisk={onCopyAtRisk}
              onCopyMessage={onCopyMessage}
              exportHref={atRiskExportHref}
              cofounderHref={cofounderHref}
            />
          )}
        </div>
      </div>

      {personKey ? (
        <TimelineDrawer
          timeline={timeline}
          loading={timelineLoading}
          error={timelineError}
          onClose={onClosePerson}
        />
      ) : null}
    </div>
  )
}

function OverviewTab({
  data,
  onSegment,
  onTab,
  cofounderHref,
}: {
  data: CustomerInsights
  onSegment: (value: CustomerInsightSegment) => void
  onTab: (value: CustomerInsightTab) => void
  cofounderHref: (prompt: string) => string
}) {
  const health = data.health
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="max-w-3xl text-xs leading-5 text-muted-foreground">{data.identity.note}</p>
        <Chip tone={data.identity.usesUserIds ? "success" : "warning"}>
          {data.identity.usesUserIds ? "User-level data" : "Visitor-level data"}
        </Chip>
      </div>

      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <Kpi label="Active people" value={formatNumber(health.activePeople)} hint={`${formatNumber(health.sessions)} sessions`} icon={Users} tone="primary" />
        <Kpi
          label={health.newSignups > 0 ? "New signups" : "New in window"}
          value={formatNumber(health.newSignups > 0 ? health.newSignups : health.newPeople)}
          hint={`${formatNumber(health.returningPeople)} returning`}
          icon={UserPlus}
          tone="success"
        />
        <Kpi
          label="DAU / MAU"
          value={percent(health.stickiness)}
          hint={`${formatNumber(health.dau)} daily · ${formatNumber(health.mau)} monthly`}
          icon={Gauge}
          tone="primary"
        />
        <Kpi
          label="Sessions / person"
          value={health.avgSessionsPerPerson.toFixed(1)}
          hint="In this window"
          icon={Repeat2}
          tone="muted"
        />
        <Kpi
          label="Activation"
          value={percent(health.activationRate)}
          hint="First key action in 24h"
          icon={Target}
          tone="success"
        />
        <Kpi
          label="At-risk people"
          value={formatNumber(health.atRiskPeople)}
          hint="Silent 7+ days"
          icon={UserMinus}
          tone="danger"
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <LifecycleFunnel data={data} />
        <ActivationCard data={data} cofounderHref={cofounderHref} />
      </div>

      <RepeatFeaturesCard data={data} />

      <div>
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold tracking-tight">Health segments</h3>
            <p className="text-xs text-muted-foreground">
              Every person is in one bucket. The filter at the top narrows the people list and actions, not these
              retention numbers.
            </p>
          </div>
          <Chip tone="muted">{formatNumber(health.activePeople)} active</Chip>
        </div>
        <div className="mt-2 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
          {data.segments
            .filter((item) => item.key !== "casual")
            .map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  onSegment(
                    item.key === "champions" ? "power" : item.key === "slipping" ? "at_risk" : item.key === "new" ? "new" : item.key === "unactivated" ? "unactivated" : "all",
                  )
                  onTab("diagnostics")
                }}
                className="group flex min-w-0 flex-col gap-2 rounded-xl border border-border/80 bg-card p-3 text-left transition-colors hover:bg-muted/40"
              >
                <div className="flex items-center justify-between gap-2">
                  <Chip tone={SEGMENT_TONE[item.key]}>{item.label}</Chip>
                  <span className="text-sm font-semibold tabular-nums">{formatNumber(item.people)}</span>
                </div>
                <p className="line-clamp-2 text-xs leading-5 text-muted-foreground">{item.description}</p>
                <span className="mt-auto inline-flex items-center gap-1 text-[11px] font-medium text-primary">
                  View people <ChevronRight className="size-3" aria-hidden />
                </span>
              </button>
            ))}
        </div>
        {data.segments.find((item) => item.key === "casual")?.people ? (
          <p className="mt-2 text-xs text-muted-foreground">
            {formatNumber(data.segments.find((item) => item.key === "casual")?.people ?? 0)} casual people are active but
            not yet frequent, recent or paying enough to be champions.
          </p>
        ) : null}
      </div>

      <div className="rounded-xl border border-border/80 bg-muted/15 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-sm font-medium">Founder-to-user loop</p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Atai records the user ID your app sends, not customer emails. Copy the IDs into your email tool, export the
              list, or ask the co-founder to draft the message.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                onSegment("at_risk")
                onTab("diagnostics")
              }}
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              <UserMinus className="size-3.5" aria-hidden />
              Slipping users
            </button>
            <Link
              href={cofounderHref("Draft a win-back campaign for the people who used the product at least twice but have been silent for 7 or more days. Ask me for the offer and tone before writing the final copy.")}
              className={buttonVariants({ size: "sm" })}
            >
              <Sparkles className="size-3.5" aria-hidden />
              Draft win-back campaign
            </Link>
          </div>
        </div>
      </div>

      <InsightList data={data} onTab={onTab} cofounderHref={cofounderHref} compact />
    </div>
  )
}

function CohortsTab({ data, cofounderHref }: { data: CustomerInsights; cofounderHref: (prompt: string) => string }) {
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold tracking-tight">Retention by {data.cohortBasis === "signup" ? "signup week" : "first-seen week"}</h3>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {data.cohortBasis === "signup"
              ? "Each row is a signup week; people without a signup event are placed by the week they were first seen. A person counts as retained in a week when they did anything in that week."
              : "No signup event was recorded, so each row is the week a person was first seen. Send a signup event to cohort by signup date."}
          </p>
        </div>
        <Chip tone="muted">{formatNumber(data.health.activePeople)} people</Chip>
      </div>

      <CohortHeatmap data={data} />

      <div className="grid gap-3 md:grid-cols-2">
        <div className="rounded-xl border border-border/80 bg-card p-4">
          <div className="flex items-center gap-2">
            <Clock className="size-4 text-muted-foreground" aria-hidden />
            <p className="text-sm font-medium">What the shape says</p>
          </div>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            {data.cohorts.length === 0
              ? "No cohorts are measurable in this window yet."
              : "A steep drop between Week 0 and Week 1 is usually onboarding; a later drop is usually value or habit. The Week 4 and Week 8 cells only appear when the window is long enough to measure them."}
          </p>
        </div>
        <div className="rounded-xl border border-border/80 bg-card p-4">
          <div className="flex items-center gap-2">
            <AlertTriangle className="size-4 text-amber-600 dark:text-amber-400" aria-hidden />
            <p className="text-sm font-medium">Churn diagnosis</p>
          </div>
          {data.insights.find((insight) => insight.id === "churn-diagnosis") ? (
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              {data.insights.find((insight) => insight.id === "churn-diagnosis")?.detail}
            </p>
          ) : (
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              Not enough observable people yet to compare the early action. Keep collecting events for another week.
            </p>
          )}
          <Link
            href={cofounderHref("Read the customer cohort retention table and propose the single onboarding change most likely to improve week-1 and week-2 retention.")}
            className={cn(buttonVariants({ variant: "outline", size: "sm" }), "mt-3")}
          >
            <Sparkles className="size-3.5" aria-hidden />
            Ask the co-founder
          </Link>
        </div>
      </div>
    </div>
  )
}

function DiagnosticsTab({
  data,
  segment,
  onSegment,
  onPerson,
  onCopyAtRisk,
  onCopyMessage,
  exportHref,
  cofounderHref,
}: {
  data: CustomerInsights
  segment: CustomerInsightSegment
  onSegment: (value: CustomerInsightSegment) => void
  onPerson: (key: string) => void
  onCopyAtRisk: () => void
  onCopyMessage: () => void
  exportHref: string
  cofounderHref: (prompt: string) => string
}) {
  const people = peopleForSegment(data, segment)
  const selectedSegment = segmentForFilter(segment)
  return (
    <div className="flex flex-col gap-5">
      <InsightList data={data} cofounderHref={cofounderHref} onCopyAtRisk={onCopyAtRisk} />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 rounded-xl border border-border/80 bg-card">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 p-4">
            <div>
              <h3 className="text-sm font-semibold tracking-tight">
                {selectedSegment ? data.segments.find((item) => item.key === selectedSegment)?.label : "People"}
              </h3>
              <p className="text-xs text-muted-foreground">
                {selectedSegment
                  ? data.segments.find((item) => item.key === selectedSegment)?.description
                  : "A sample of active people, newest activity first. Export for the full list."}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={onCopyAtRisk}
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                <Copy className="size-3.5" aria-hidden />
                Copy at-risk IDs
              </button>
              <button
                type="button"
                onClick={onCopyMessage}
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                <MessageSquare className="size-3.5" aria-hidden />
                Copy check-in message
              </button>
              <Link href={exportHref} className={buttonVariants({ variant: "outline", size: "sm" })}>
                <Download className="size-3.5" aria-hidden />
                Export at-risk list
              </Link>
              <Link href={cofounderHref("Draft a personal check-in message for the slipping-away customers. Keep it short, human and specific to the product.")} className={buttonVariants({ size: "sm" })}>
                <Mail className="size-3.5" aria-hidden />
                Draft check-in
              </Link>
            </div>
          </div>
          <div className="divide-y divide-border/70">
            {people.length === 0 ? (
              <p className="p-4 text-sm text-muted-foreground">No people match this segment in the window.</p>
            ) : (
              people.map((person) => (
                <PersonRow key={person.key} person={person} onOpen={() => onPerson(person.key)} />
              ))
            )}
          </div>
          <p className="border-t border-border/70 p-4 text-xs leading-5 text-muted-foreground">
            Atai does not receive your customers&apos; email addresses. Use the copied user IDs in your email or CRM tool,
            or export the list. The co-founder can draft the message, but it cannot send from here.
          </p>
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          <FrictionPanel data={data} />
          <div className="rounded-xl border border-border/80 bg-card p-4">
            <p className="text-sm font-medium">Segments</p>
            <div className="mt-2 flex flex-col gap-1.5">
              {data.segments
                .filter((item) => item.key !== "casual")
                .map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() =>
                      onSegment(
                        item.key === "champions" ? "power" : item.key === "slipping" ? "at_risk" : item.key === "new" ? "new" : item.key === "unactivated" ? "unactivated" : "all",
                      )
                    }
                    className={cn(
                      "flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition-colors hover:bg-muted",
                      segment === (item.key === "champions" ? "power" : item.key === "slipping" ? "at_risk" : item.key === "new" ? "new" : item.key === "unactivated" ? "unactivated" : "all")
                        ? "bg-muted"
                        : "",
                    )}
                  >
                    <span className="flex items-center gap-2">
                      <Chip tone={SEGMENT_TONE[item.key]}>{item.label}</Chip>
                    </span>
                    <span className="tabular-nums text-muted-foreground">{formatNumber(item.people)}</span>
                  </button>
                ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

function Kpi({
  label,
  value,
  hint,
  icon: Icon,
  tone,
}: {
  label: string
  value: string
  hint: string
  icon: typeof Users
  tone: ChipTone
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-xl border border-border/80 bg-card p-3">
      <div className="flex items-center gap-1.5">
        <span className={cn("grid size-6 place-items-center rounded-md", KPI_ICON_TONE[tone])}>
          <Icon className="size-3.5" aria-hidden />
        </span>
        <p className="truncate font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">{label}</p>
      </div>
      <p className="mt-0.5 text-xl font-semibold tabular-nums tracking-tight">{value}</p>
      <p className="truncate text-[11px] text-muted-foreground" title={hint}>{hint}</p>
    </div>
  )
}

function RepeatFeaturesCard({ data }: { data: CustomerInsights }) {
  const engagement = data.engagement
  return (
    <div className="rounded-xl border border-border/80 bg-card p-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold tracking-tight">What repeat users do</h3>
          <p className="text-xs text-muted-foreground">
            Core actions ranked by adoption among people with 2+ sessions. The lift compares them with one-session people.
          </p>
        </div>
        <Chip tone="muted">
          {formatNumber(engagement.repeatPeople)} repeat · {formatNumber(engagement.oneSessionPeople)} one-session
        </Chip>
      </div>
      {engagement.topRepeatActions.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">
          Not enough repeat users yet. Send core-action events so this card can separate habit-forming features from one-off
          visits.
        </p>
      ) : (
        <div className="mt-3 flex flex-col gap-2">
          {engagement.topRepeatActions.map((action) => (
            <div key={action.name} className="flex min-w-0 flex-wrap items-center gap-2 sm:flex-nowrap">
              <code className="w-full shrink-0 truncate rounded bg-muted px-2 py-1 text-[11px] sm:w-40" title={action.name}>
                {action.name}
              </code>
              <div className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-primary/60"
                  style={{ width: `${Math.max(2, action.repeatAdoption * 100)}%` }}
                />
              </div>
              <span className="w-24 shrink-0 text-right text-[11px] tabular-nums text-muted-foreground">
                {formatNumber(action.repeatPeople)} repeat · {percent(action.repeatAdoption)}
              </span>
              <Chip tone={action.lift > 0.1 ? "success" : "muted"}>
                {action.lift > 0 ? "+" : ""}
                {Math.round(action.lift * 100)} pts
              </Chip>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function LifecycleFunnel({ data }: { data: CustomerInsights }) {
  const max = Math.max(1, ...data.lifecycle.map((step) => step.people))
  return (
    <div className="rounded-xl border border-border/80 bg-card p-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold tracking-tight">Lifecycle funnel</h3>
          <p className="text-xs text-muted-foreground">Signup → first key action → repeat → paid or retained.</p>
        </div>
        {data.biggestDropOff ? (
          <Chip tone="danger">
            Biggest drop: {data.biggestDropOff.from} → {data.biggestDropOff.to}
          </Chip>
        ) : null}
      </div>
      <div className="mt-4 flex flex-col gap-2">
        {data.lifecycle.map((step) => {
          const width = Math.max(2, (step.people / max) * 100)
          const isDrop = data.biggestDropOff?.to === step.label
          return (
            <div key={step.key} className={cn("rounded-lg p-2", isDrop && "bg-rose-500/5 ring-1 ring-rose-500/20")}>
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-medium">{step.label}</span>
                <span className="tabular-nums text-muted-foreground">
                  {formatNumber(step.people)}
                  {step.conversionFromSignup !== null ? ` · ${percent(step.conversionFromSignup)} of signup` : ""}
                </span>
              </div>
              <div className="mt-1 h-2 overflow-hidden rounded-full bg-muted">
                <div
                  className={cn("h-full rounded-full", isDrop ? "bg-rose-500/70" : "bg-primary/60")}
                  style={{ width: `${width}%` }}
                />
              </div>
              {step.conversionFromPrevious !== null && step.key !== "signup" ? (
                <p className="mt-1 text-[11px] text-muted-foreground">
                  {percent(step.conversionFromPrevious)} from the previous step
                  {step.peopleLost ? ` · ${formatNumber(step.peopleLost)} people lost` : ""}
                </p>
              ) : null}
            </div>
          )
        })}
      </div>
    </div>
  )
}

function ActivationCard({ data, cofounderHref }: { data: CustomerInsights; cofounderHref: (prompt: string) => string }) {
  const activation = data.activation
  return (
    <div className="flex flex-col rounded-xl border border-border/80 bg-card p-4">
      <div className="flex items-center gap-2">
        <span className="grid size-8 place-items-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
          <Zap className="size-4" aria-hidden />
        </span>
        <div>
          <p className="text-sm font-semibold">Aha! moment</p>
          <p className="text-[11px] text-muted-foreground">The early action that correlates with staying.</p>
        </div>
      </div>
      {activation ? (
        <div className="mt-3 flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Chip tone="success">+{Math.round(activation.lift * 100)} pts</Chip>
            <code className="max-w-full truncate rounded bg-muted px-2 py-1 text-xs">{activation.action}</code>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-lg bg-emerald-500/5 p-2">
              <p className="text-lg font-semibold tabular-nums text-emerald-700 dark:text-emerald-300">
                {percent(activation.rateWith)}
              </p>
              <p className="text-[11px] text-muted-foreground">
                {formatNumber(activation.retainedWith)} of {formatNumber(activation.sampleWith)} retained
              </p>
            </div>
            <div className="rounded-lg bg-muted/40 p-2">
              <p className="text-lg font-semibold tabular-nums">{percent(activation.rateWithout)}</p>
              <p className="text-[11px] text-muted-foreground">
                {formatNumber(activation.retainedWithout)} of {formatNumber(activation.sampleWithout)} retained
              </p>
            </div>
          </div>
          <p className="text-xs leading-5 text-muted-foreground">
            Within {activation.windowHours} hours · {activation.retentionDays}-day retention. Only people with enough
            observation time are counted.
          </p>
          <Link
            href={cofounderHref(`Design a first-run flow that gets every new user to ${activation.action} within 24 hours. Show the smallest set of steps and the message to send.`)}
            className={cn(buttonVariants({ variant: "outline", size: "sm" }), "mt-auto")}
          >
            <Sparkles className="size-3.5" aria-hidden />
            Make this the first win
          </Link>
        </div>
      ) : (
        <div className="mt-3 flex flex-1 flex-col gap-2">
          <p className="text-sm leading-6 text-muted-foreground">
            Not enough people in both groups yet. At least {CUSTOMER_MIN_SAMPLE} people who did the action and{" "}
            {CUSTOMER_MIN_SAMPLE} who did not are needed before naming a winner.
          </p>
          <p className="text-xs text-muted-foreground">
            Send a few custom events for the core actions in your app so this card can compare them.
          </p>
        </div>
      )}
    </div>
  )
}

function CohortHeatmap({ data }: { data: CustomerInsights }) {
  if (data.cohorts.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border bg-muted/20 p-6 text-sm text-muted-foreground">
        No cohorts are measurable yet. A cohort needs at least one person in the window.
      </div>
    )
  }
  return (
    <div className="overflow-x-auto rounded-xl border border-border/80">
      <table className="w-full min-w-[620px] text-left text-xs">
        <caption className="sr-only">
          Retention by cohort week, with Week 0, Week 1, Week 2, Week 4 and Week 8.
        </caption>
        <thead className="bg-muted/30 text-muted-foreground">
          <tr>
            <th className="px-3 py-2 font-medium">Cohort</th>
            <th className="px-3 py-2 font-medium">People</th>
            {data.cohortWeeks.map((week) => (
              <th key={week} className="px-3 py-2 text-center font-medium">
                Week {week}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border/70">
          {data.cohorts.map((cohort) => (
            <CohortRow key={cohort.cohortStart} cohort={cohort} />
          ))}
        </tbody>
      </table>
    </div>
  )
}

function CohortRow({ cohort }: { cohort: CustomerCohortRow }) {
  return (
    <tr>
      <td className="px-3 py-2 font-medium">{cohort.cohortLabel}</td>
      <td className="px-3 py-2 tabular-nums text-muted-foreground">{formatNumber(cohort.size)}</td>
      {cohort.retention.map((value, index) => (
        <td key={index} className="px-1 py-1 text-center">
          <span
            className={cn(
              "inline-flex min-w-12 justify-center rounded-md px-2 py-1 font-medium tabular-nums",
              heatClass(value),
            )}
          >
            {value === null ? "—" : percent(value)}
          </span>
        </td>
      ))}
    </tr>
  )
}

function InsightList({
  data,
  cofounderHref,
  onCopyAtRisk,
  onTab,
  compact = false,
}: {
  data: CustomerInsights
  cofounderHref: (prompt: string) => string
  onCopyAtRisk?: () => void
  onTab?: (value: CustomerInsightTab) => void
  compact?: boolean
}) {
  if (data.insights.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border bg-muted/20 p-4 text-sm text-muted-foreground">
        No diagnosis is strong enough to name yet. Keep collecting events; the report will not invent advice from a thin
        sample.
      </div>
    )
  }
  return (
    <div className="flex flex-col gap-2">
      {!compact ? (
        <div>
          <h3 className="text-sm font-semibold tracking-tight">Insights & recommendations</h3>
          <p className="text-xs text-muted-foreground">Each card names a pattern and gives you the next action.</p>
        </div>
      ) : null}
      {data.insights.slice(0, compact ? 3 : 6).map((insight) => (
        <InsightCard
          key={insight.id}
          insight={insight}
          cofounderHref={cofounderHref}
          onCopyAtRisk={onCopyAtRisk}
          onTab={onTab}
        />
      ))}
    </div>
  )
}

function InsightCard({
  insight,
  cofounderHref,
  onCopyAtRisk,
  onTab,
}: {
  insight: CustomerInsight
  cofounderHref: (prompt: string) => string
  onCopyAtRisk?: () => void
  onTab?: (value: CustomerInsightTab) => void
}) {
  const style = TONE_STYLES[insight.tone]
  return (
    <div className={cn("rounded-xl border p-3", style.box)}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 items-start gap-2">
          <AlertTriangle className={cn("mt-0.5 size-4 shrink-0", style.icon)} aria-hidden />
          <div className="min-w-0">
            <p className="text-sm font-medium">{insight.title}</p>
            <p className="mt-0.5 text-xs leading-5 text-muted-foreground">{insight.detail}</p>
          </div>
        </div>
        {insight.metric ? <Chip tone={insight.tone === "positive" ? "success" : insight.tone === "critical" ? "danger" : "muted"}>{insight.metric}</Chip> : null}
      </div>
      {insight.action ? (
        <div className="mt-2 flex flex-wrap gap-2">
          {insight.action.kind === "copy_at_risk" && onCopyAtRisk ? (
            <button type="button" onClick={onCopyAtRisk} className={buttonVariants({ variant: "outline", size: "sm" })}>
              <Copy className="size-3.5" aria-hidden />
              {insight.action.label}
            </button>
          ) : null}
          {insight.action.kind === "cofounder" && insight.action.prompt ? (
            <Link href={cofounderHref(insight.action.prompt)} className={buttonVariants({ variant: "outline", size: "sm" })}>
              <Sparkles className="size-3.5" aria-hidden />
              {insight.action.label}
            </Link>
          ) : null}
          {insight.action.kind === "open_diagnostics" && onTab ? (
            <button type="button" onClick={() => onTab("diagnostics")} className={buttonVariants({ variant: "outline", size: "sm" })}>
              <BarChart3 className="size-3.5" aria-hidden />
              {insight.action.label}
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}

function PersonRow({ person, onOpen }: { person: CustomerPerson; onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex w-full min-w-0 items-center gap-3 p-3 text-left transition-colors hover:bg-muted/40"
    >
      <span className="grid size-8 shrink-0 place-items-center rounded-full bg-muted text-xs font-semibold uppercase">
        {person.id.slice(0, 1)}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-1.5">
          <span className="truncate font-mono text-xs font-medium">{shortId(person.id)}</span>
          <Chip tone={person.identified ? "success" : "muted"}>{person.identified ? "User ID" : "Visitor"}</Chip>
          <Chip tone={SEGMENT_TONE[person.segment]}>{person.segment}</Chip>
          {person.paid ? <Chip tone="success">Paid</Chip> : null}
        </span>
        <span className="mt-0.5 block truncate text-[11px] text-muted-foreground">
          {dayLabel(person.lastSeenDaysAgo)} · {formatNumber(person.sessions)} sessions · {formatNumber(person.coreActions)} core actions
          {person.topActions.length > 0 ? ` · ${person.topActions.join(", ")}` : ""}
        </span>
      </span>
      <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
    </button>
  )
}

function FrictionPanel({ data }: { data: CustomerInsights }) {
  const friction = data.friction
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-border/80 bg-card p-4">
      <div>
        <h3 className="text-sm font-semibold tracking-tight">Friction & feature graveyard</h3>
        <p className="text-xs text-muted-foreground">Where people get stuck, and what they never use.</p>
      </div>
      <div className="flex flex-col gap-2">
        {[...friction.rageClicks, ...friction.deadClicks].slice(0, 3).map((item) => (
          <div key={`${item.kind}-${item.path}`} className="rounded-lg bg-muted/30 p-2">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="flex min-w-0 items-center gap-1.5">
                <Flame className="size-3.5 shrink-0 text-rose-500" aria-hidden />
                <span className="truncate font-mono">{item.path}</span>
              </span>
              <span className="shrink-0 tabular-nums text-muted-foreground">{formatNumber(item.count)}</span>
            </div>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              {item.kind === "rage_click" ? "Rage clicks" : "Dead clicks"} · {percent(item.rate)} of sessions
            </p>
          </div>
        ))}
        {friction.forms.slice(0, 2).map((form) => (
          <div key={form.form} className="rounded-lg bg-muted/30 p-2">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="flex min-w-0 items-center gap-1.5">
                <MousePointerClick className="size-3.5 shrink-0 text-amber-500" aria-hidden />
                <span className="truncate font-mono">{form.form}</span>
              </span>
              <span className="shrink-0 tabular-nums text-muted-foreground">{percent(form.completionRate)}</span>
            </div>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              {formatNumber(form.abandoned)} abandoned · {formatNumber(form.errors)} errors
            </p>
          </div>
        ))}
        {friction.lowAdoption.slice(0, 3).map((item) => (
          <div key={item.name} className="rounded-lg bg-muted/30 p-2">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="flex min-w-0 items-center gap-1.5">
                <Trash2 className="size-3.5 shrink-0 text-sky-500" aria-hidden />
                <span className="truncate font-mono">{item.name}</span>
              </span>
              <span className="shrink-0 tabular-nums text-muted-foreground">{percent(item.share)}</span>
            </div>
            <p className="mt-0.5 text-[11px] text-muted-foreground">Low adoption · {formatNumber(item.people)} people</p>
          </div>
        ))}
        {friction.rageClicks.length === 0 &&
        friction.deadClicks.length === 0 &&
        friction.forms.length === 0 &&
        friction.lowAdoption.length === 0 ? (
          <p className="text-xs text-muted-foreground">No friction signal has crossed the reporting threshold yet.</p>
        ) : null}
      </div>
    </div>
  )
}

function TimelineDrawer({
  timeline,
  loading,
  error,
  onClose,
}: {
  timeline: CustomerPersonTimeline | null
  loading: boolean
  error: string | null
  onClose: () => void
}) {
  return (
    <div className="fixed inset-0 z-[60] flex justify-end" role="dialog" aria-modal="true" aria-label="User timeline">
      <button type="button" className="absolute inset-0 bg-black/30" onClick={onClose} aria-label="Close user timeline" />
      <div className="relative flex h-full w-full max-w-md flex-col border-l border-border bg-card shadow-2xl">
        <div className="flex items-center justify-between gap-2 border-b border-border/70 p-4">
          <div className="min-w-0">
            <p className="text-sm font-semibold">User journey</p>
            <p className="truncate text-xs text-muted-foreground">
              {timeline ? shortId(timeline.person.id) : "Loading…"}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
            aria-label="Close user timeline"
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          {error ? (
            <ErrorState message={error} onRetry={onClose} />
          ) : loading ? (
            <div className="flex flex-col gap-2" aria-busy="true" aria-label="Loading user timeline">
              {[1, 2, 3, 4].map((item) => (
                <div key={item} className="h-14 animate-pulse rounded-lg bg-muted" />
              ))}
            </div>
          ) : !timeline || timeline.events.length === 0 ? (
            <p className="text-sm text-muted-foreground">No actions were recorded for this person in the window.</p>
          ) : (
            <>
              <div className="mb-3 grid grid-cols-2 gap-2">
                <MiniStat label="Sessions" value={formatNumber(timeline.person.sessions)} />
                <MiniStat label="Core actions" value={formatNumber(timeline.person.coreActions)} />
                <MiniStat label="Last seen" value={dayLabel(timeline.person.lastSeenDaysAgo)} />
                <MiniStat label="Segment" value={timeline.person.segment} />
              </div>
              <ol className="relative flex flex-col gap-3 border-l border-border/70 pl-4">
                {timeline.events.map((event, index) => (
                  <li key={`${event.at}-${index}`} className="relative">
                    <span className="absolute -left-[21px] top-1 size-2 rounded-full bg-primary" aria-hidden />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-medium">{event.name}</span>
                      <span className="text-[11px] text-muted-foreground">{formatTimestamp(event.at)}</span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      {event.path ?? event.label ?? event.kind ?? "Event"}
                      {typeof event.revenueMinor === "number"
                        ? ` · ${(event.revenueMinor / 100).toFixed(2)} ${event.currency ?? ""}`
                        : ""}
                    </p>
                  </li>
                ))}
              </ol>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-muted/30 p-2">
      <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground">{label}</p>
      <p className="mt-0.5 text-sm font-semibold tabular-nums">{value}</p>
    </div>
  )
}

function LoadingState() {
  return (
    <div className="flex flex-col gap-3" aria-busy="true" aria-label="Loading customer insights">
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {[1, 2, 3, 4, 5, 6].map((item) => (
          <div key={item} className="h-24 animate-pulse rounded-xl bg-muted" />
        ))}
      </div>
      <div className="h-48 animate-pulse rounded-xl bg-muted" />
      <div className="grid gap-3 md:grid-cols-2">
        <div className="h-40 animate-pulse rounded-xl bg-muted" />
        <div className="h-40 animate-pulse rounded-xl bg-muted" />
      </div>
    </div>
  )
}

function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-rose-500/25 bg-rose-500/5 p-8 text-center">
      <AlertTriangle className="size-6 text-rose-600 dark:text-rose-400" aria-hidden />
      <div>
        <p className="text-sm font-medium">Customer insights could not load</p>
        <p className="mt-1 max-w-md text-sm text-muted-foreground">{message}</p>
      </div>
      <button type="button" onClick={onRetry} className={buttonVariants({ variant: "outline", size: "sm" })}>
        <RefreshCw className="size-3.5" aria-hidden />
        Try again
      </button>
    </div>
  )
}

function EmptyState() {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border bg-muted/20 p-8 text-center">
      <Users className="size-6 text-muted-foreground" aria-hidden />
      <div>
        <p className="text-sm font-medium">No customer data yet</p>
        <p className="mt-1 max-w-md text-sm text-muted-foreground">
          Install the snippet or SDK and send `userId` with the events that matter. This report will fill in as people
          use the app.
        </p>
      </div>
      <Link href="/projects" className={buttonVariants({ variant: "outline", size: "sm" })}>
        <Sparkles className="size-3.5" aria-hidden />
        Open your applications
      </Link>
    </div>
  )
}

function NoPeopleState({ data }: { data: CustomerInsights }) {
  return (
    <div className="flex flex-col gap-3">
      <div className="rounded-xl border border-amber-500/25 bg-amber-500/5 p-4">
        <p className="text-sm font-medium">Events are arriving, but no person identity was sent</p>
        <p className="mt-1 text-sm leading-6 text-muted-foreground">
          {data.identity.unidentifiedEvents} events had no user, visitor or session id. Send a stable `userId` (or at
          least `visitorId`) with the event so Atai can group actions into a person.
        </p>
      </div>
      <EmptyState />
    </div>
  )
}

export function CustomerInsightsLocked({
  denialMessage,
  onClose,
}: {
  denialMessage?: string
  onClose?: () => void
}) {
  return (
    <div className="flex flex-col gap-4 p-5">
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary ring-1 ring-primary/15">
          <ShieldAlert className="size-5" aria-hidden />
        </span>
        <div>
          <h2 className="text-lg font-semibold tracking-tight">Customer insights is a Scale feature</h2>
          <p className="mt-1 max-w-xl text-sm leading-6 text-muted-foreground">
            {denialMessage ??
              "Cohort retention, activation correlation and churn diagnosis are included on Scale and Enterprise."}
          </p>
        </div>
      </div>
      <ul className="grid gap-2 text-sm text-muted-foreground sm:grid-cols-2">
        <li className="flex items-center gap-2"><Check className="size-4 text-emerald-500" aria-hidden /> Retention cohorts by signup week</li>
        <li className="flex items-center gap-2"><Check className="size-4 text-emerald-500" aria-hidden /> The early action that predicts staying</li>
        <li className="flex items-center gap-2"><Check className="size-4 text-emerald-500" aria-hidden /> RFM health segments and churn risk</li>
        <li className="flex items-center gap-2"><Check className="size-4 text-emerald-500" aria-hidden /> One-click user timelines and exports</li>
      </ul>
      <div className="flex flex-wrap gap-2">
        <Link href="/settings/billing" className={buttonVariants({ size: "sm" })}>
          See plans
        </Link>
        {onClose ? (
          <button type="button" onClick={onClose} className={buttonVariants({ variant: "outline", size: "sm" })}>
            Close
          </button>
        ) : null}
      </div>
    </div>
  )
}

export { WINDOWS, SEGMENTS, TABS, CUSTOMER_MIN_SAMPLE }
