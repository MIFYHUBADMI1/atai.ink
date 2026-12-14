import type { ReactNode } from "react"

import Link from "next/link"
import {
  Activity,
  AlertCircle,
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  CheckCircle2,
  Clock,
  Download,
  Filter,
  Globe2,
  Info,
  KeyRound,
  Layers,
  Link2,
  LogIn,
  LogOut,
  Minus,
  MinusCircle,
  Monitor,
  MousePointerClick,
  Route,
  Sparkles,
  TrendingUp,
  Users,
} from "lucide-react"

import {
  DistributionDonut,
  HorizontalBarChart,
  KpiBarSparkline,
  TrafficTrendChart,
  type BarDatum,
  type DonutSlice,
} from "@/components/connected-business/analytics-charts"
import { AudiencePanel } from "@/components/connected-business/audience-panel"
import { EngagementBento } from "@/components/connected-business/engagement-bento"
import { Chip, SectionCard, StatTile } from "@/components/connected-business/page-ui"
import { RetentionMatrix } from "@/components/connected-business/retention-matrix"
import { SessionExplorer } from "@/components/connected-business/session-explorer"
import { confidenceView, showConfidenceBanner } from "@/lib/analytics/product/confidence"
import { collectorChecks, missingCollectorSignals, type CollectorCheck } from "@/lib/analytics/product/diagnostics"
import type {
  ProductComparison,
  ProductComparisonMetric,
  ProductFunnel,
  ProductRetention,
  ProductTimelineSession,
} from "@/lib/analytics/product/insights"
import type { ProductDayStat, ProductSummary } from "@/lib/analytics/product/summary"
import { formatCompactMoney, formatCompactNumber, formatNumber } from "@/lib/client/format"
import { formatPromotionDate, type PromotionImpactView } from "@/lib/types/promotions"
import { cn } from "@/lib/utils"

/**
 * The business analytics workspace.
 *
 * One page answers the questions a founder actually asks, in the order they ask
 * them: is anyone here, where did they come from, what did they do, where did
 * they stop, did they come back, and what should I fix first. Headline numbers
 * lead, then interactive charts carry the detail a table cannot: traffic over
 * time, acquisition mix, the busiest pages and clicks, a funnel, cohort
 * retention and the sessions behind every number.
 */

function percent(value: number): string {
  return `${Math.round(value * 100)}%`
}

function money(minor: number, currency: string): string {
  return formatCompactMoney(minor, currency)
}

/** A KPI count stays short: 382K+, 3.82M+, 1.24B+. */
function count(value: number): string {
  return formatCompactNumber(value, { plus: true })
}

function duration(ms?: number): string {
  if (!ms || ms <= 0) return "—"
  const seconds = Math.round(ms / 1000)
  if (seconds < 60) return `${seconds}s`
  const minutes = Math.floor(seconds / 60)
  const rest = seconds % 60
  return rest === 0 ? `${minutes}m` : `${minutes}m ${rest}s`
}

function TrendBadge({
  metric,
  previousLabel = "previous",
  from,
  invert = false,
}: {
  metric: ProductComparisonMetric
  previousLabel?: string
  /** The baseline value, shown as "from 8" instead of "more than previous". */
  from?: string
  /** Lower is better, as with bounce rate. */
  invert?: boolean
}) {
  if (metric.changePct === null) {
    if (metric.current > 0 && metric.previous === 0) {
      return (
        <span className="inline-flex w-fit items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
          <Minus className="size-3" aria-hidden />
          First data
        </span>
      )
    }
    return (
      <span className="inline-flex w-fit items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
        <Minus className="size-3" aria-hidden />
        {metric.current === 0 && metric.previous === 0 ? "No data yet" : "No baseline data"}
      </span>
    )
  }
  if (metric.changePct === 0) {
    return (
      <span className="inline-flex w-fit items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
        <Minus className="size-3" aria-hidden />
        {from ? `No change from ${from}` : `Same as ${previousLabel}`}
      </span>
    )
  }
  const positive = metric.changePct > 0
  const good = invert ? !positive : positive
  return (
    <span
      className={
        good
          ? "inline-flex w-fit items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400"
          : "inline-flex w-fit items-center gap-1 rounded-full bg-red-500/10 px-2 py-0.5 text-[11px] font-medium text-red-700 dark:text-red-400"
      }
    >
      {positive ? <ArrowUpRight className="size-3" aria-hidden /> : <ArrowDownRight className="size-3" aria-hidden />}
      <span className="font-semibold tabular-nums">
        {positive ? "+" : "−"}
        {formatNumber(Math.abs(metric.changePct))}%
      </span>{" "}
      <span className="font-normal opacity-80">
        {from ? `from ${from}` : `${positive ? "more" : "less"} than ${previousLabel}`}
      </span>
    </span>
  )
}

function KpiCard({
  label,
  value,
  icon: Icon,
  trend,
  trendFrom,
  trendInvert = false,
  hint,
  spark,
  ratio,
  accent = "primary",
  previousLabel = "previous",
}: {
  label: string
  value: React.ReactNode
  icon: React.ComponentType<{ className?: string }>
  trend?: ProductComparisonMetric
  /** Baseline value shown in the trend badge, e.g. "from 8". */
  trendFrom?: string
  /** Lower is better, as with bounce rate. */
  trendInvert?: boolean
  hint?: React.ReactNode
  /** Daily buckets for the bar sparkline; omit when the metric has no series. */
  spark?: number[]
  /** New vs returning split, drawn as a slim two-segment bar. */
  ratio?: { part: number; whole: number }
  accent?: "primary" | "emerald" | "amber" | "violet"
  /** What the trend compares against: "previous" or "before" (a promotion). */
  previousLabel?: string
}) {
  const accentClass = {
    primary: "bg-primary/10 text-primary ring-primary/15",
    emerald: "bg-emerald-500/10 text-emerald-600 ring-emerald-500/15 dark:text-emerald-400",
    amber: "bg-amber-500/10 text-amber-600 ring-amber-500/15 dark:text-amber-400",
    violet: "bg-violet-500/10 text-violet-600 ring-violet-500/15 dark:text-violet-400",
  }[accent]
  const sparkColor = {
    primary: "var(--primary)",
    emerald: "var(--color-emerald-500)",
    amber: "var(--color-amber-500)",
    violet: "var(--color-violet-500)",
  }[accent]
  const ratioPct =
    ratio && ratio.whole > 0 ? Math.round((Math.max(0, Math.min(ratio.part, ratio.whole)) / ratio.whole) * 100) : 0

  return (
    <div className="group relative flex min-w-0 flex-col rounded-2xl border border-border/80 bg-card p-4 transition-shadow hover:shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <p className="min-w-0 font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">{label}</p>
        <span className={`grid size-8 shrink-0 place-items-center rounded-lg ring-1 ${accentClass}`}>
          <Icon className="size-4" />
        </span>
      </div>

      <p className="mt-3 break-words text-3xl font-semibold tabular-nums tracking-tight">{value}</p>

      <div className="mt-2 flex min-h-5 flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
        {trend ? (
          <TrendBadge metric={trend} previousLabel={previousLabel} from={trendFrom} invert={trendInvert} />
        ) : null}
        {hint ? <span className="leading-5">{hint}</span> : null}
      </div>

      {ratio ? (
        <div className="mt-2 flex h-1.5 w-full overflow-hidden rounded-full bg-muted" aria-hidden>
          <span className="h-full bg-emerald-500/70" style={{ width: `${ratioPct}%` }} />
          <span className="h-full flex-1 bg-emerald-500/20" />
        </div>
      ) : null}

      {spark && spark.length > 1 ? (
        <div className="mt-3">
          <KpiBarSparkline values={spark} color={sparkColor} />
        </div>
      ) : null}
    </div>
  )
}

/**
 * A zero-filled daily series for a card sparkline: the real buckets from the
 * summary, with a quiet day kept as a zero so a gap reads as a gap. Bounded to
 * 30 columns so the bars stay legible in a quarter-width card.
 */
function dailySpark(summary: ProductSummary, pick: (day: ProductDayStat) => number, maxPoints = 30): number[] {
  if (summary.daily.length === 0) return []
  const byDate = new Map(summary.daily.map((day) => [day.date, day]))
  const end = new Date(`${summary.daily[summary.daily.length - 1].date}T00:00:00.000Z`).getTime()
  if (!Number.isFinite(end)) return summary.daily.map(pick)
  const count = Math.max(2, Math.min(summary.windowDays, maxPoints))
  const values: number[] = []
  for (let offset = count - 1; offset >= 0; offset -= 1) {
    const key = new Date(end - offset * 86_400_000).toISOString().slice(0, 10)
    const day = byDate.get(key)
    values.push(day ? pick(day) : 0)
  }
  return values
}

function ConfidenceStrip({ summary }: { summary: ProductSummary }) {
  if (!showConfidenceBanner(summary.sessions)) return null
  const confidence = confidenceView(summary)
  const early = confidence.level === "early"

  return (
    <div
      className={cn(
        "flex flex-col gap-2 rounded-2xl border p-4 sm:flex-row sm:items-start sm:gap-3",
        early ? "border-sky-500/20 bg-sky-500/[0.05]" : "border-border/70 bg-muted/40",
      )}
    >
      <span
        className={cn(
          "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.14em]",
          early
            ? "border-sky-500/25 bg-sky-500/10 text-sky-700 dark:text-sky-300"
            : "border-border bg-muted/60 text-muted-foreground",
        )}
      >
        <Info className="size-3" aria-hidden />
        {early ? `${confidence.label} (${confidence.headline})` : confidence.label}
      </span>
      <div className="min-w-0 text-xs leading-5 text-muted-foreground">
        <p>
          {early ? null : <span className="font-medium text-foreground">{confidence.headline}.</span>}{" "}
          {confidence.detail}
        </p>
      </div>
    </div>
  )
}

function ImpactMetric({
  label,
  metric,
  format,
  from,
  hideTrend = false,
  invert = false,
}: {
  label: string
  metric: ProductComparisonMetric
  format: (value: number) => string
  /** The baseline value, shown as "from 8". */
  from?: string
  hideTrend?: boolean
  invert?: boolean
}) {
  return (
    <div className="flex min-w-0 flex-col items-start gap-1 rounded-xl border border-border/70 bg-background/80 p-3">
      <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">{label}</p>
      <p className="text-xl font-semibold tabular-nums">{format(metric.current)}</p>
      {hideTrend ? null : <TrendBadge metric={metric} from={from} invert={invert} />}
    </div>
  )
}

/**
 * The impact of the first paid package, on top of the ordinary report.
 *
 * The baseline is the same-length window ending on the day the first package
 * was bought; the current side is the page's window. That is what makes "8
 * visits then, 100 now" readable as +1,150%, even when the site had no earlier
 * comparison. The baseline never moves, so the measurement continues after the
 * package ends and after a later package is bought.
 */
function PromotionImpactCard({ impact }: { impact: PromotionImpactView }) {
  const comparison = impact.comparison
  const revenue = (minor: number) =>
    comparison.revenueComparable && comparison.revenueCurrency
      ? money(minor, comparison.revenueCurrency)
      : "—"
  const statusClass = impact.active
    ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
    : "border-border bg-muted/60 text-muted-foreground"

  return (
    <SectionCard
      icon={TrendingUp}
      title="Promotion impact"
      description={`Baseline: ${formatPromotionDate(impact.purchasedAt)} — the day you bought ${impact.packageName}. Each number is the current ${impact.days}-day window compared with the ${impact.days} days before that date.`}
      className="border-primary/30 bg-gradient-to-br from-primary/[0.10] via-card to-emerald-500/[0.09] shadow-sm motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-top-1 motion-safe:duration-300 motion-reduce:animate-none"
      bodyClassName="relative"
      actions={
        <>
          <Chip tone="primary">Baseline fixed</Chip>
          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.14em]",
              statusClass,
            )}
          >
            {impact.active ? (
              <span className="size-1.5 animate-pulse rounded-full bg-emerald-500" aria-hidden />
            ) : null}
            {impact.active
              ? `First package running · ends ${formatPromotionDate(impact.endsAt)}`
              : `First package ended ${formatPromotionDate(impact.endsAt)} · still measuring`}
          </span>
        </>
      }
    >
      <div
        aria-hidden
        className="pointer-events-none absolute -top-24 -right-12 size-56 rounded-full bg-primary/10 blur-3xl"
      />
      <div className="relative grid grid-cols-2 gap-3 sm:grid-cols-3">
        <ImpactMetric
          label="Visits"
          metric={comparison.sessions}
          format={count}
          from={count(comparison.sessions.previous)}
        />
        <ImpactMetric
          label="Visitors"
          metric={comparison.visitors}
          format={count}
          from={count(comparison.visitors.previous)}
        />
        <ImpactMetric
          label="Page views"
          metric={comparison.pageViews}
          format={count}
          from={count(comparison.pageViews.previous)}
        />
        <ImpactMetric
          label="Conversions"
          metric={comparison.conversions}
          format={count}
          from={count(comparison.conversions.previous)}
        />
        <ImpactMetric
          label="Conversion rate"
          metric={comparison.conversionRate}
          format={percent}
          from={percent(comparison.conversionRate.previous)}
        />
        <ImpactMetric
          label="Revenue"
          metric={comparison.revenueMinor}
          format={revenue}
          from={
            comparison.revenueComparable && comparison.revenueCurrency
              ? money(comparison.revenueMinor.previous, comparison.revenueCurrency)
              : undefined
          }
          hideTrend={!comparison.revenueComparable}
        />
      </div>
      <p className="relative mt-3 text-xs leading-5 text-muted-foreground">
        The baseline never moves: buying another package later does not restart it, and the comparison keeps running
        after this package ends.
      </p>
      {!comparison.revenueComparable ? (
        <p className="relative mt-1 text-xs leading-5 text-muted-foreground">
          Revenue is not compared because the two windows do not share one currency.
        </p>
      ) : null}
    </SectionCard>
  )
}

/**
 * The KPI grid the At-a-glance card and the Overview summary share. Exported
 * so the dashboard shows the same numbers, trend badges and "What this means"
 * signals as the analytics page, not a second interpretation of them.
 */
export function AnalyticsKpiGrid({
  summary,
  comparison,
  promotion = null,
}: {
  summary: ProductSummary
  comparison: ProductComparison | null
  promotion?: PromotionImpactView | null
}) {
  const dailySessions = dailySpark(summary, (day) => day.sessions)
  const dailyVisitors = dailySpark(summary, (day) => day.visitors)
  const dailyViews = dailySpark(summary, (day) => day.pageViews)
  const previousLabel = promotion ? "before" : "previous"
  const revenueValue =
    summary.revenue.totalMinor !== undefined && summary.revenue.currency
      ? money(summary.revenue.totalMinor, summary.revenue.currency)
      : "—"

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          previousLabel={previousLabel}
          label="Visits"
          value={count(summary.sessions)}
          icon={Activity}
          trend={comparison?.sessions}
          trendFrom={promotion && comparison ? count(comparison.sessions.previous) : undefined}
          hint={`${count(summary.totalEvents)} events recorded`}
          spark={dailySessions}
          accent="primary"
        />
        <KpiCard
          previousLabel={previousLabel}
          label="Visitors"
          value={count(summary.visitors)}
          icon={Users}
          trend={comparison?.visitors}
          trendFrom={promotion && comparison ? count(comparison.visitors.previous) : undefined}
          hint={`${count(summary.newVisitors)} new · ${count(summary.returningVisitors)} returning`}
          ratio={{ part: summary.newVisitors, whole: summary.visitors }}
          spark={dailyVisitors}
          accent="emerald"
        />
        <KpiCard
          previousLabel={previousLabel}
          label="Page views"
          value={count(summary.pageViews)}
          icon={BarChart3}
          trend={comparison?.pageViews}
          trendFrom={promotion && comparison ? count(comparison.pageViews.previous) : undefined}
          hint={`${summary.daily.length} active day${summary.daily.length === 1 ? "" : "s"}`}
          spark={dailyViews}
          accent="violet"
        />
        <KpiCard
          previousLabel={previousLabel}
          label="Converted"
          value={percent(summary.conversionRate)}
          icon={TrendingUp}
          trend={comparison?.conversionRate}
          trendFrom={promotion && comparison ? percent(comparison.conversionRate.previous) : undefined}
          hint={`${count(summary.uniqueConverters)} of ${count(summary.visitors)} visitors`}
          accent="amber"
        />
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          previousLabel={previousLabel}
          label="Median visit"
          value={duration(summary.medianSessionMs)}
          icon={Clock}
          trend={comparison?.medianSessionMs}
          trendFrom={
            promotion && comparison?.medianSessionMs
              ? duration(comparison.medianSessionMs.previous)
              : undefined
          }
          hint="time on the site"
          accent="primary"
        />
        <KpiCard
          previousLabel={previousLabel}
          label="Leave after one page"
          value={percent(summary.bounceRate)}
          icon={LogOut}
          trend={comparison?.bounceRate}
          trendInvert
          trendFrom={
            promotion && comparison?.bounceRate ? percent(comparison.bounceRate.previous) : undefined
          }
          hint={`${count(Math.round(summary.bounceRate * summary.sessions))} of ${count(summary.sessions)} visits`}
          accent="amber"
        />
        <KpiCard
          previousLabel={previousLabel}
          label="Median pages / visit"
          value={summary.medianPagesPerSession}
          icon={Layers}
          trend={comparison?.medianPagesPerSession}
          trendFrom={
            promotion && comparison?.medianPagesPerSession
              ? formatNumber(comparison.medianPagesPerSession.previous)
              : undefined
          }
          hint={`avg ${summary.pagesPerSession}`}
          accent="violet"
        />
        <KpiCard
          previousLabel={previousLabel}
          label="Revenue"
          value={revenueValue}
          icon={TrendingUp}
          accent="emerald"
          trend={comparison?.revenueComparable ? comparison.revenueMinor : undefined}
          trendFrom={
            promotion && comparison?.revenueComparable && comparison.revenueCurrency
              ? money(comparison.revenueMinor.previous, comparison.revenueCurrency)
              : undefined
          }
          hint={
            comparison?.revenueComparable && comparison.revenueCurrency
              ? `${money(comparison.revenueMinor.current, comparison.revenueCurrency)} this window`
              : summary.revenue.byCurrency.length > 1
                ? "multiple currencies — see revenue"
                : "no paid conversions yet"
          }
        />
      </div>

      {summary.signals.length > 0 ? (
        <div className="mt-3 rounded-2xl border border-primary/20 bg-primary/5 p-4">
          <p className="flex items-center gap-2 text-sm font-medium">
            <Sparkles className="size-4 text-primary" aria-hidden />
            What this means
          </p>
          <ul className="mt-2 flex flex-col gap-1.5">
            {summary.signals.map((signal) => (
              <li key={signal} className="text-sm leading-6 text-foreground/85">
                {signal}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </>
  )
}

function AtAGlance({
  comparison,
  summary,
  exportHref,
  briefAction,
  promotion = null,
}: {
  comparison: ProductComparison | null
  summary: ProductSummary
  exportHref: string
  briefAction?: ReactNode
  /** Set when the page is showing the promotion baseline comparison. */
  promotion?: PromotionImpactView | null
}) {
  return (
    <SectionCard
      icon={TrendingUp}
      title="At a glance"
      description={
        promotion
          ? `Compared with ${formatPromotionDate(promotion.purchasedAt)}, the day you bought your first package. The baseline stays fixed after the package ends.`
          : comparison
            ? `This window compared with the ${comparison.previousWindowDays} days before it.`
            : `The last ${summary.windowDays} days, measured from the snippet or the SDK.`
      }
      actions={
        <>
          {briefAction}
          <Chip tone={summary.sampled ? "warning" : promotion ? "primary" : "muted"}>
            {summary.sampled
              ? "sampled"
              : promotion
                ? `baseline ${formatPromotionDate(promotion.purchasedAt)}`
                : `last ${summary.windowDays} days`}
          </Chip>
          <Link href={exportHref} className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline">
            <Download className="size-3.5" aria-hidden />
            Export CSV
          </Link>
        </>
      }
    >
      <AnalyticsKpiGrid summary={summary} comparison={comparison} promotion={promotion} />
    </SectionCard>
  )
}

function ago(ms?: number): string {
  if (!ms) return "no event yet"
  const seconds = Math.max(0, Math.round((Date.now() - ms) / 1000))
  if (seconds < 60) return `${seconds}s ago`
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  return `${Math.floor(hours / 24)}d ago`
}

function CheckIcon({ status }: { status: CollectorCheck["status"] }) {
  if (status === "ok") return <CheckCircle2 className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden />
  if (status === "optional") return <MinusCircle className="size-4 shrink-0 text-muted-foreground" aria-hidden />
  return <AlertCircle className="size-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden />
}

function CollectorHealthCard({ summary, keysHref }: { summary: ProductSummary; keysHref: string }) {
  const checks = collectorChecks(summary)
  const missing = missingCollectorSignals(summary)
  if (missing.length === 0) return null

  return (
    <SectionCard
      icon={Activity}
      title="Only part of the visit is arriving"
      description="Atai has some events, but not the rest of what an ordinary visit produces. This is usually where the snippet is installed, not lost data."
      actions={<Chip tone="warning">{missing.length} signal{missing.length === 1 ? "" : "s"} missing</Chip>}
    >
      <div className="grid gap-2 sm:grid-cols-2">
        {checks.map((check) => (
          <div
            key={check.key}
            className={`flex items-start gap-2.5 rounded-xl border p-3 ${
              check.status === "missing" ? "border-amber-500/30 bg-amber-500/5" : "border-border/70 bg-background/40"
            }`}
          >
            <CheckIcon status={check.status} />
            <div className="min-w-0">
              <p className="text-sm font-medium">{check.label}</p>
              <p className="mt-0.5 text-xs leading-5 text-muted-foreground">{check.detail}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-1.5">
        <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">Events received</span>
        {summary.eventCounts.map((event) => (
          <Chip key={`received-${event.name}`}>
            {event.name} · {event.count}
          </Chip>
        ))}
      </div>

      <div className="mt-4 rounded-xl border border-border bg-background/40 p-4">
        <p className="text-sm font-medium">What to check</p>
        <ol className="mt-2 flex list-decimal flex-col gap-2 pl-4 text-sm leading-6 text-muted-foreground">
          <li>
            Put the snippet in the shared layout or header so <span className="font-medium text-foreground">every page</span>{" "}
            loads it — not only the landing page.
          </li>
          <li>
            In a single-page app, the snippet records <code>history.pushState</code> and{" "}
            <code>history.replaceState</code>. If your router changes pages another way, call{" "}
            <code>window.ataiAnalytics.pageview()</code> after each route change.
          </li>
          <li>
            Click, scroll and leave the tab on the site, then wait five seconds and reload this page. Events are batched,
            so a very short visit can arrive together when the tab is hidden.
          </li>
        </ol>
        <p className="mt-3 border-t border-border/70 pt-3 text-xs text-muted-foreground" suppressHydrationWarning>
          Last event: {ago(summary.lastEventAt)} ·{" "}
          <Link href={keysHref} className="font-medium text-primary hover:underline">
            Check the browser key
          </Link>
        </p>
      </div>
    </SectionCard>
  )
}

function ChartLegend({ items }: { items: Array<{ label: string; color: string }> }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      {items.map((item) => (
        <span key={item.label} className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
          <span className="size-2 rounded-full" style={{ backgroundColor: item.color }} aria-hidden />
          {item.label}
        </span>
      ))}
    </div>
  )
}

function TrendCard({ summary }: { summary: ProductSummary }) {
  return (
    <SectionCard
      icon={Activity}
      title="Traffic over time"
      description="Page views, visits and visitors per day, with the latest day and its change against the day before."
      actions={
        <ChartLegend
          items={[
            { label: "Page views", color: "var(--primary)" },
            { label: "Visits", color: "var(--color-emerald-500)" },
            { label: "Visitors", color: "var(--color-amber-500)" },
          ]}
        />
      }
    >
      {summary.daily.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border bg-background/40 p-4 text-sm leading-6 text-muted-foreground">
          <span className="font-medium text-foreground">No daily trend yet.</span> The chart fills as soon as events
          arrive on more than one day.
        </p>
      ) : (
        <TrafficTrendChart daily={summary.daily} height={300} />
      )}
    </SectionCard>
  )
}

function sourceSlices(summary: ProductSummary): DonutSlice[] {
  if (summary.channels.length > 0) {
    return summary.channels.slice(0, 6).map((channel) => ({ name: channel.channel, value: channel.sessions }))
  }
  if (summary.referrers.length > 0) {
    return summary.referrers.slice(0, 6).map((referrer) => ({ name: referrer.host, value: referrer.sessions }))
  }
  return summary.devices.slice(0, 6).map((device) => ({ name: device.device, value: device.sessions }))
}

function SourcesCard({ summary }: { summary: ProductSummary }) {
  const slices = sourceSlices(summary)
  return (
    <SectionCard
      icon={Globe2}
      title="Where visits come from"
      description="Sessions grouped by channel, referrer or device — whichever the snippet recorded."
    >
      {slices.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border bg-background/40 p-4 text-sm leading-6 text-muted-foreground">
          <span className="font-medium text-foreground">No acquisition detail yet.</span> A referrer or UTM tag on the
          first visit fills this chart.
        </p>
      ) : (
        <DistributionDonut slices={slices} centerLabel="visits" centerValue={count(summary.sessions)} />
      )}

      {summary.devices.length > 0 ? (
        <div className="mt-4 border-t border-border/70 pt-3">
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">Devices</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {summary.devices.map((device) => (
              <Chip key={device.device}>
                <Monitor className="size-3" aria-hidden />
                {device.device} · {count(device.sessions)}
              </Chip>
            ))}
          </div>
        </div>
      ) : null}

      {summary.campaigns.length > 0 ? (
        <div className="mt-3 border-t border-border/70 pt-3">
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">Campaigns</p>
          <ul className="mt-2 divide-y divide-border/60">
            {summary.campaigns.slice(0, 4).map((campaign) => (
              <li
                key={`${campaign.source}-${campaign.medium}-${campaign.campaign}`}
                className="flex min-w-0 items-center gap-3 py-1.5 text-xs"
              >
                <span className="min-w-0 flex-1 truncate">
                  {[campaign.source, campaign.medium, campaign.campaign].filter(Boolean).join(" / ") || campaign.channel}
                </span>
                <span className="shrink-0 tabular-nums text-muted-foreground">{count(campaign.sessions)}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </SectionCard>
  )
}

function TopPagesCard({ summary }: { summary: ProductSummary }) {
  const data: BarDatum[] = summary.topPages.slice(0, 8).map((page) => ({ label: page.path, value: page.views }))
  return (
    <SectionCard
      icon={Route}
      title="Busiest pages"
      description="Page views per path. Hover a bar to see the exact count."
    >
      {data.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border bg-background/40 p-4 text-sm leading-6 text-muted-foreground">
          <span className="font-medium text-foreground">No pages recorded yet.</span> The first page view fills this
          chart.
        </p>
      ) : (
        <>
          <HorizontalBarChart data={data} unit="views" />
          <ul className="mt-3 divide-y divide-border/60 border-t border-border/60 pt-1">
            {summary.topPages.slice(0, 5).map((page) => (
              <li key={page.path} className="flex min-w-0 items-center gap-3 py-1.5 text-xs">
                <span className="min-w-0 flex-1 truncate font-mono" title={page.path}>
                  {page.path}
                </span>
                <span className="shrink-0 tabular-nums text-muted-foreground">{count(page.views)} views</span>
                <span className="shrink-0 tabular-nums text-muted-foreground">
                  {page.views > 0 ? percent(page.exits / page.views) : "0%"} exit
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </SectionCard>
  )
}

function TopClicksCard({ summary }: { summary: ProductSummary }) {
  const data: BarDatum[] = summary.topClicks.slice(0, 8).map((click) => ({ label: click.label, value: click.count }))
  return (
    <SectionCard
      icon={MousePointerClick}
      title="Most pressed elements"
      description="What visitors click most, with the page it sits on."
    >
      {data.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border bg-background/40 p-4 text-sm leading-6 text-muted-foreground">
          <span className="font-medium text-foreground">No clicks recorded yet.</span> Click events fill this chart.
        </p>
      ) : (
        <>
          <HorizontalBarChart data={data} color="var(--color-violet-500)" unit="clicks" />
          <ul className="mt-3 divide-y divide-border/60 border-t border-border/60 pt-1">
            {summary.topClicks.slice(0, 5).map((click) => (
              <li key={`${click.path}-${click.label}`} className="flex min-w-0 items-center gap-3 py-1.5 text-xs">
                <span className="min-w-0 flex-1 truncate" title={click.label}>
                  {click.label}
                </span>
                <span className="shrink-0 truncate font-mono text-[10px] text-muted-foreground" title={click.path}>
                  {click.path}
                </span>
                <span className="shrink-0 tabular-nums text-muted-foreground">{count(click.count)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </SectionCard>
  )
}

function FunnelCard({ funnel }: { funnel: ProductFunnel }) {
  const first = funnel.steps[0]?.reached ?? 0
  const data: BarDatum[] = funnel.steps.map((step) => ({ label: step.label, value: step.reached }))
  return (
    <SectionCard
      icon={Filter}
      title="Where they drop off"
      description="Each step counts the visits (or visitors) that reached it after the previous step."
      actions={<Chip tone={funnel.sampled ? "warning" : "muted"}>{funnel.scope} scope</Chip>}
    >
      {funnel.steps.length === 0 || first === 0 ? (
        <p className="rounded-xl border border-dashed border-border bg-background/40 p-4 text-sm leading-6 text-muted-foreground">
          <span className="font-medium text-foreground">No funnel data in this window.</span> Once a visit reaches the
          first step and a later step, the drop-off between them appears here.
        </p>
      ) : (
        <div className="flex flex-col gap-4">
          <HorizontalBarChart data={data} unit={funnel.scope === "visitor" ? "visitors" : "visits"} />
          <ol className="flex flex-col gap-2 border-t border-border/70 pt-3">
            {funnel.steps.map((step) => (
              <li key={`${step.index}-${step.label}`} className="flex min-w-0 flex-wrap items-baseline justify-between gap-2 text-xs">
                <p className="min-w-0 break-words font-medium">
                  <span className="mr-2 font-mono text-[11px] text-muted-foreground">{step.index + 1}</span>
                  {step.label}
                </p>
                <p className="shrink-0 tabular-nums text-muted-foreground">
                  {count(step.reached)} · {percent(step.conversionRate)} of first step
                  {step.index > 0 ? ` · ${count(step.dropped)} lost (${percent(step.dropOffRate)})` : ""}
                </p>
              </li>
            ))}
          </ol>
          <p className="border-t border-border/70 pt-3 text-xs text-muted-foreground">
            Overall: {percent(funnel.overallConversionRate)} of the first step reached the last.
          </p>
        </div>
      )}
    </SectionCard>
  )
}

function RevenueCard({ summary }: { summary: ProductSummary }) {
  if (summary.revenue.byCurrency.length === 0 && summary.conversionStats.length === 0) return null
  const conversionData: BarDatum[] = summary.conversionStats
    .slice(0, 8)
    .map((conversion) => ({ label: conversion.name, value: conversion.count }))
  return (
    <SectionCard
      icon={TrendingUp}
      title="Revenue and conversions"
      description="Paid conversions recorded by the app, grouped by currency and event. Never summed across currencies."
    >
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {summary.revenue.byCurrency.map((row) => (
          <StatTile key={row.currency} label={row.currency} value={money(row.totalMinor, row.currency)} hint={`${count(row.conversions)} paid`} />
        ))}
        <StatTile label="Converted" value={percent(summary.conversionRate)} hint={`${count(summary.uniqueConverters)} visitors`} icon={TrendingUp} tone="primary" />
        {summary.revenue.averageOrderValueMinor !== undefined && summary.revenue.currency ? (
          <StatTile label="Average order" value={money(summary.revenue.averageOrderValueMinor, summary.revenue.currency)} />
        ) : null}
      </div>
      {conversionData.length > 0 ? (
        <div className="mt-4 border-t border-border/70 pt-3">
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">Conversions by event</p>
          <div className="mt-2">
            <HorizontalBarChart data={conversionData} color="var(--color-emerald-500)" unit="events" />
          </div>
        </div>
      ) : null}
    </SectionCard>
  )
}

function AudienceCard({ summary }: { summary: ProductSummary }) {
  return (
    <SectionCard
      icon={Globe2}
      title="Audience and paths"
      description="Where visits happen, the routes they take, and the events the app records."
    >
      <AudiencePanel
        countries={summary.geo.countries}
        visitors={summary.visitors}
        windowDays={summary.windowDays}
        journeys={summary.journeys}
        conversions={summary.conversions}
        customEvents={summary.customEvents}
      />
    </SectionCard>
  )
}

type TrafficTone = "entry" | "exit" | "referrer"

/** Soft fills behind each row: emerald for entries, amber/rose for exits, a cool tint for referrers. */
const TRAFFIC_FILLS: Record<TrafficTone, string> = {
  entry: "bg-gradient-to-r from-emerald-500/25 to-emerald-500/5",
  exit: "bg-gradient-to-r from-amber-500/25 to-amber-500/5",
  referrer: "bg-gradient-to-r from-sky-500/20 to-sky-500/5",
}

const DOMAIN_TONES = [
  "bg-sky-500/15 text-sky-700 dark:text-sky-400",
  "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
  "bg-violet-500/15 text-violet-700 dark:text-violet-400",
  "bg-amber-500/15 text-amber-700 dark:text-amber-400",
  "bg-rose-500/15 text-rose-700 dark:text-rose-400",
]

function hashOf(value: string): number {
  return [...value].reduce((sum, char) => sum + char.charCodeAt(0), 0)
}

function domainTone(host: string): string {
  return DOMAIN_TONES[hashOf(host) % DOMAIN_TONES.length]
}

/** A real bottleneck is rose; a warm exit is amber. The fill carries the meaning. */
function exitFill(share: number): string {
  return share >= 0.3
    ? "bg-gradient-to-r from-rose-500/25 to-rose-500/5"
    : "bg-gradient-to-r from-amber-500/25 to-amber-500/5"
}

/**
 * The closest thing to a favicon we can draw without telling a third party who
 * referred the visit: a tinted tile with the domain's first letter.
 */
function DomainMark({ host }: { host: string }) {
  const letter = host.replace(/^www\./, "").trim().charAt(0).toUpperCase() || "?"
  return (
    <span
      aria-hidden
      className={`grid size-5 shrink-0 place-items-center rounded-[6px] text-[10px] font-semibold uppercase ring-1 ring-inset ring-black/5 dark:ring-white/10 ${domainTone(host)}`}
    >
      {letter}
    </span>
  )
}

/** The visible label without the scheme or a leading www.; the raw URL stays in the title. */
export function referrerLabel(url: string): string {
  return url.replace(/^https?:\/\//i, "").replace(/^www\./i, "")
}

function ProgressRow({
  tone,
  label,
  title,
  value,
  ratio,
  fillClass,
  leading,
}: {
  tone: TrafficTone
  label: string
  /** The full address for the hover tooltip; falls back to the label. */
  title?: string
  value: number
  ratio: number
  /** Overrides the tone fill — used for severity-shaded exit rows. */
  fillClass?: string
  leading?: ReactNode
}) {
  const width = Math.min(100, Math.max(0, ratio * 100))
  return (
    <li className="relative min-w-0 overflow-hidden rounded-lg transition-colors hover:bg-muted/25">
      <span
        aria-hidden
        className={`absolute inset-y-0 left-0 rounded-lg ${fillClass ?? TRAFFIC_FILLS[tone]}`}
        style={{ width: `${width}%` }}
      />
      <div className="relative flex min-w-0 items-center gap-2 px-2 py-1.5">
        {leading}
        <span className="min-w-0 flex-1 truncate font-mono text-[12.5px] leading-5" title={title ?? label}>
          {label}
        </span>
        <span className="shrink-0 text-[12px] tabular-nums text-muted-foreground">
          <span className="font-medium text-foreground/80">{formatCompactNumber(value, { plus: true })}</span>
          <span aria-hidden className="mx-1 text-muted-foreground/40">
            •
          </span>
          {Math.round(ratio * 100)}%
        </span>
      </div>
    </li>
  )
}

/** The one-line summary above a list: how many visits, and how concentrated they are. */
function TrafficMeta({ totalLabel, topShare }: { totalLabel: string; topShare: number | null }) {
  return (
    <div className="flex items-baseline justify-between gap-2 text-[11px]">
      <span className="font-medium text-muted-foreground">{totalLabel}</span>
      <span className="tabular-nums text-muted-foreground/80">
        {topShare === null ? "—" : `top ${Math.round(topShare * 100)}%`}
      </span>
    </div>
  )
}

function PagePathRows({
  pages,
  tone,
  empty,
}: {
  pages: ProductSummary["entryPages"]
  tone: "entry" | "exit"
  empty: string
}) {
  const total = pages.reduce((sum, page) => sum + page.sessions, 0)
  if (pages.length === 0) {
    return <p className="py-6 text-center text-xs text-muted-foreground">{empty}</p>
  }
  return (
    <ul className="flex flex-col gap-1">
      {pages.map((page) => {
        const share = total > 0 ? page.sessions / total : 0
        return (
          <ProgressRow
            key={`${tone}-${page.path}`}
            tone={tone}
            fillClass={tone === "exit" ? exitFill(share) : undefined}
            label={page.path}
            value={page.sessions}
            ratio={share}
          />
        )
      })}
    </ul>
  )
}

function ReferrerRows({ referrers }: { referrers: ProductSummary["referrerUrls"] }) {
  const total = referrers.reduce((sum, referrer) => sum + referrer.sessions, 0)
  if (referrers.length === 0) {
    return (
      <div className="flex min-h-[168px] flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border/70 bg-muted/10 px-4 py-6 text-center">
        <span className="grid size-9 place-items-center rounded-xl bg-muted text-muted-foreground">
          <Link2 className="size-4" aria-hidden />
        </span>
        <p className="text-sm font-medium text-foreground/80">No external referrers</p>
        <p className="max-w-[22ch] text-xs leading-5 text-muted-foreground">
          Visitors arrived directly or from untracked sources
        </p>
      </div>
    )
  }

  return (
    <ul className="flex flex-col gap-1">
      {referrers.map((referrer) => (
        <ProgressRow
          key={`${referrer.host}-${referrer.url}`}
          tone="referrer"
          leading={<DomainMark host={referrer.host} />}
          label={referrerLabel(referrer.url)}
          title={referrer.url}
          value={referrer.sessions}
          ratio={total > 0 ? referrer.sessions / total : 0}
        />
      ))}
    </ul>
  )
}

function topShareOf(rows: Array<{ sessions: number }>): number | null {
  const total = rows.reduce((sum, row) => sum + row.sessions, 0)
  const top = rows[0]
  return top && total > 0 ? top.sessions / total : null
}

export function TrafficDetailCard({ summary }: { summary: ProductSummary }) {
  const entryTotal = summary.entryPages.reduce((sum, page) => sum + page.sessions, 0)
  const exitTotal = summary.exitPages.reduce((sum, page) => sum + page.sessions, 0)
  const referrerTotal = summary.referrerUrls.reduce((sum, referrer) => sum + referrer.sessions, 0)

  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-start gap-3">
        <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary ring-1 ring-primary/15">
          <Route className="size-4" aria-hidden />
        </span>
        <div className="min-w-0">
          <h2 className="break-words text-base font-semibold tracking-tight sm:text-lg">Entry, exit and referrers</h2>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-muted-foreground">
            The page a visit started on, the page it ended on, and the full referring address where one exists.
          </p>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        <SectionCard
          icon={LogIn}
          title="Entry pages"
          description="Where visits begin."
          className="flex h-full flex-col"
          bodyClassName="flex flex-1 flex-col gap-3"
        >
          <TrafficMeta
            totalLabel={`${count(entryTotal)} ${entryTotal === 1 ? "entry" : "entries"}`}
            topShare={topShareOf(summary.entryPages)}
          />
          <PagePathRows pages={summary.entryPages} tone="entry" empty="No entry page was recorded in this window." />
        </SectionCard>

        <SectionCard
          icon={LogOut}
          title="Exit pages"
          description="Where visits end."
          className="flex h-full flex-col"
          bodyClassName="flex flex-1 flex-col gap-3"
        >
          <TrafficMeta
            totalLabel={`${count(exitTotal)} ${exitTotal === 1 ? "exit" : "exits"}`}
            topShare={topShareOf(summary.exitPages)}
          />
          <PagePathRows pages={summary.exitPages} tone="exit" empty="No exit page was recorded in this window." />
        </SectionCard>

        <SectionCard
          icon={Globe2}
          title="Referrer addresses"
          description="Where referred visits came from."
          className="flex h-full flex-col md:col-span-2 lg:col-span-1"
          bodyClassName="flex flex-1 flex-col gap-3"
        >
          {summary.referrerUrls.length > 0 ? (
            <TrafficMeta
              totalLabel={`${count(referrerTotal)} referred ${
                referrerTotal === 1 ? "visit" : "visits"
              }`}
              topShare={topShareOf(summary.referrerUrls)}
            />
          ) : null}
          <ReferrerRows referrers={summary.referrerUrls} />
          <p className="mt-auto border-t border-border/70 pt-2 text-[11px] text-muted-foreground">
            Direct / untracked visits excluded
          </p>
        </SectionCard>
      </div>
    </section>
  )
}

function EngagementDetailCard({
  summary,
  siteUrl,
  screenshotHref,
}: {
  summary: ProductSummary
  siteUrl?: string | null
  screenshotHref?: string | null
}) {
  const { scroll, forms, engagement, heatmap, intent } = summary
  const hasDetail =
    scroll.byPage.length > 0 ||
    forms.length > 0 ||
    engagement.topRageTargets.length > 0 ||
    engagement.topDeadTargets.length > 0 ||
    heatmap.length > 0 ||
    intent.averageScore > 0

  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-start gap-3">
        <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary ring-1 ring-primary/15">
          <MousePointerClick className="size-4" aria-hidden />
        </span>
        <div className="min-w-0">
          <h2 className="break-words text-base font-semibold tracking-tight sm:text-lg">Engagement detail</h2>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-muted-foreground">
            How far people read, which forms they finish, where they get stuck, and the zones they press most.
          </p>
        </div>
      </div>

      {hasDetail ? (
        <EngagementBento
          scroll={scroll}
          forms={forms}
          engagement={engagement}
          heatmap={heatmap}
          intent={intent}
          siteUrl={siteUrl}
          screenshotHref={screenshotHref}
        />
      ) : (
        <p className="rounded-2xl border border-dashed border-border/70 bg-card p-5 text-sm text-muted-foreground">
          No scroll, form or click detail in this window yet.
        </p>
      )}
    </section>
  )
}

function TimelineCard({ timeline }: { timeline: ProductTimelineSession[] }) {
  return (
    <SectionCard
      icon={Activity}
      title="Recent sessions"
      description="Newest first. Open a session to replay it page by page, event by event."
      actions={<Chip>{timeline.length} session{timeline.length === 1 ? "" : "s"}</Chip>}
    >
      <SessionExplorer sessions={timeline} />
    </SectionCard>
  )
}

function EmptyAnalytics({ keysHref }: { keysHref: string }) {
  return (
    <SectionCard
      icon={BarChart3}
      title="No visits recorded yet"
      description="Create a browser key, then paste the snippet into the head of every page. The first visit fills this page within a minute."
      actions={
        <Link
          href={keysHref}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
        >
          <KeyRound className="size-4" aria-hidden />
          Create a browser key
        </Link>
      }
    />
  )
}

export function BusinessAnalyticsView({
  summary,
  comparison,
  promotionImpact = null,
  funnel,
  retention,
  timeline,
  keysHref,
  exportHref,
  siteUrl,
  screenshotHref,
  briefAction,
}: {
  summary: ProductSummary
  comparison: ProductComparison | null
  /** Set when the founder turned on the promotion baseline comparison. */
  promotionImpact?: PromotionImpactView | null
  funnel: ProductFunnel
  retention: ProductRetention
  timeline: ProductTimelineSession[]
  keysHref: string
  exportHref: string
  /** The founder's own origin, so the click heatmap previews their pages. */
  siteUrl?: string | null
  /** The capture endpoint used when a page refuses to be framed. */
  screenshotHref?: string | null
  /** The always-available fix brief download, with its issue count. */
  briefAction?: ReactNode
}) {
  if (summary.sessions === 0 && !promotionImpact) {
    return (
      <div className="flex flex-col gap-6">
        <EmptyAnalytics keysHref={keysHref} />
        <SectionCard
          icon={MousePointerClick}
          title="What this page will show"
          description="Every number is measured from the snippet or the SDK. Nothing is inferred from a third-party dashboard."
        >
          <ul className="grid gap-2 text-sm leading-6 text-muted-foreground sm:grid-cols-2">
            <li>Visits, visitors, page views, bounce and median visit time.</li>
            <li>Channels, UTM campaigns, first touch and full referrer addresses.</li>
            <li>Country, region and city, from coarse edge geography — never an IP.</li>
            <li>Revenue by currency, conversions, average order value and conversion rate.</li>
            <li>Scroll depth, forms, rage/dead clicks, click heatmap and intent.</li>
            <li>Entry and exit pages, journeys, funnels, cohort retention and a session timeline.</li>
          </ul>
        </SectionCard>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-6">
      {promotionImpact ? <PromotionImpactCard impact={promotionImpact} /> : null}

      <AtAGlance
        comparison={comparison}
        summary={summary}
        exportHref={exportHref}
        briefAction={briefAction}
        promotion={promotionImpact}
      />

      <ConfidenceStrip summary={summary} />

      <CollectorHealthCard summary={summary} keysHref={keysHref} />

      <div className="grid gap-4 xl:grid-cols-3">
        <div className="min-w-0 xl:col-span-2">
          <TrendCard summary={summary} />
        </div>
        <div className="min-w-0">
          <SourcesCard summary={summary} />
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <TopPagesCard summary={summary} />
        <TopClicksCard summary={summary} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <FunnelCard funnel={funnel} />
        <RetentionMatrix retention={retention} />
      </div>

      <RevenueCard summary={summary} />

      <AudienceCard summary={summary} />

      <TrafficDetailCard summary={summary} />
      <EngagementDetailCard summary={summary} siteUrl={siteUrl} screenshotHref={screenshotHref} />
      <TimelineCard timeline={timeline} />
    </div>
  )
}
