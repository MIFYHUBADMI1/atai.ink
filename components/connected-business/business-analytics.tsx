import Link from "next/link"
import {
  Activity,
  AlertCircle,
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  CheckCircle2,
  Clock,
  Filter,
  Globe2,
  KeyRound,
  Minus,
  MinusCircle,
  MousePointerClick,
  Repeat2,
  Route,
  TrendingUp,
} from "lucide-react"

import { Chip, SectionCard, StatTile } from "@/components/connected-business/page-ui"
import { ProductAnalyticsPanel } from "@/components/marketing/product-analytics"
import { collectorChecks, missingCollectorSignals, type CollectorCheck } from "@/lib/analytics/product/diagnostics"
import type {
  ProductComparison,
  ProductFunnel,
  ProductRetention,
  ProductTimelineSession,
} from "@/lib/analytics/product/insights"
import type { ProductSummary } from "@/lib/analytics/product/summary"

/**
 * The business analytics workspace.
 *
 * One page answers the questions a founder actually asks, in the order they ask
 * them: is anyone here, where did they come from, what did they do, where did
 * they stop, did they come back, and what should I fix first. The summary panel
 * carries the page/click/revenue detail; the cards around it carry the parts a
 * single summary cannot show — a funnel, cohort retention and the recent
 * session timeline.
 */

function percent(value: number): string {
  return `${Math.round(value * 100)}%`
}

function money(minor: number, currency: string): string {
  return `${(minor / 100).toFixed(2)} ${currency}`
}

function duration(ms?: number): string {
  if (!ms || ms <= 0) return "—"
  const seconds = Math.round(ms / 1000)
  if (seconds < 60) return `${seconds}s`
  const minutes = Math.floor(seconds / 60)
  const rest = seconds % 60
  return rest === 0 ? `${minutes}m` : `${minutes}m ${rest}s`
}

function stamp(ms: number): string {
  return new Date(ms).toISOString().replace("T", " ").slice(0, 16)
}

function delta(metric: ProductComparison["sessions"]): string {
  if (metric.changePct === null) return "no previous data"
  if (metric.changePct === 0) return "same as previous"
  return `${Math.abs(metric.changePct)}% ${metric.changePct > 0 ? "more" : "less"} than previous`
}

function DeltaIcon({ metric }: { metric: ProductComparison["sessions"] }) {
  if (metric.changePct === null || metric.changePct === 0) {
    return <Minus className="size-3" aria-hidden />
  }
  return metric.changePct > 0 ? <ArrowUpRight className="size-3" aria-hidden /> : <ArrowDownRight className="size-3" aria-hidden />
}

function ComparisonCard({ comparison, summary }: { comparison: ProductComparison; summary: ProductSummary }) {
  return (
    <SectionCard
      icon={TrendingUp}
      title="At a glance"
      description={`This window compared with the ${comparison.previousWindowDays} days before it.`}
      actions={<Chip tone={summary.sampled ? "warning" : "muted"}>{summary.sampled ? "sampled" : `last ${summary.windowDays} days`}</Chip>}
    >
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Visits" value={summary.sessions} hint={<span className="inline-flex items-center gap-1"><DeltaIcon metric={comparison.sessions} />{delta(comparison.sessions)}</span>} />
        <StatTile label="Visitors" value={summary.visitors} hint={<span className="inline-flex items-center gap-1"><DeltaIcon metric={comparison.visitors} />{delta(comparison.visitors)}</span>} />
        <StatTile label="Page views" value={summary.pageViews} hint={<span className="inline-flex items-center gap-1"><DeltaIcon metric={comparison.pageViews} />{delta(comparison.pageViews)}</span>} />
        <StatTile label="Converted" value={percent(summary.conversionRate)} hint={<span className="inline-flex items-center gap-1"><DeltaIcon metric={comparison.conversionRate} />{delta(comparison.conversionRate)}</span>} />
      </div>
      <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Median visit" value={duration(summary.medianSessionMs)} hint="time on the site" icon={Clock} tone="primary" />
        <StatTile label="Leave after one page" value={percent(summary.bounceRate)} hint={`${summary.totalEvents} events recorded`} />
        <StatTile label="Pages per visit" value={summary.pagesPerSession} hint={`${summary.newVisitors} new · ${summary.returningVisitors} returning`} />
        <StatTile
          label="Revenue"
          value={summary.revenue.totalMinor !== undefined && summary.revenue.currency ? money(summary.revenue.totalMinor, summary.revenue.currency) : "—"}
          hint={
            comparison.revenueComparable && comparison.revenueCurrency
              ? `${money(comparison.revenueMinor.current, comparison.revenueCurrency)} this window`
              : summary.revenue.byCurrency.length > 1
                ? "multiple currencies — see revenue"
                : "no paid conversions yet"
          }
        />
      </div>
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

function FunnelCard({ funnel }: { funnel: ProductFunnel }) {
  const first = funnel.steps[0]?.reached ?? 0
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
          <ol className="flex flex-col gap-3">
            {funnel.steps.map((step) => {
              const width = first > 0 ? Math.max(2, Math.round((step.reached / first) * 100)) : 0
              return (
                <li key={`${step.index}-${step.label}`} className="min-w-0">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="min-w-0 break-words text-sm font-medium">
                      <span className="mr-2 font-mono text-[11px] text-muted-foreground">{step.index + 1}</span>
                      {step.label}
                    </p>
                    <p className="shrink-0 text-xs tabular-nums text-muted-foreground">
                      {step.reached} · {percent(step.conversionRate)} of first step
                    </p>
                  </div>
                  <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-muted">
                    <div className="h-full rounded-full bg-primary" style={{ width: `${width}%` }} />
                  </div>
                  {step.index > 0 ? (
                    <p className="mt-1 text-xs text-muted-foreground">
                      {step.dropped} lost here ({percent(step.dropOffRate)})
                    </p>
                  ) : null}
                </li>
              )
            })}
          </ol>
          <p className="border-t border-border/70 pt-3 text-xs text-muted-foreground">
            Overall: {percent(funnel.overallConversionRate)} of the first step reached the last.
          </p>
        </div>
      )}
    </SectionCard>
  )
}

function RetentionCard({ retention }: { retention: ProductRetention }) {
  return (
    <SectionCard
      icon={Repeat2}
      title="Do they come back?"
      description="Each row is a group of visitors who first appeared together. The columns are the periods after that first visit."
      actions={<Chip>{retention.unit} cohorts</Chip>}
    >
      {retention.cohorts.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border bg-background/40 p-4 text-sm leading-6 text-muted-foreground">
          <span className="font-medium text-foreground">No cohorts yet.</span> Retention needs at least one visit in
          the window. The first cohort appears after the first full period.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[620px] border-collapse text-xs">
            <thead>
              <tr className="border-b border-border/70 text-left text-muted-foreground">
                <th className="py-2 pr-3 font-medium">Cohort</th>
                <th className="py-2 pr-3 font-medium">Visitors</th>
                {Array.from({ length: retention.periods }, (_, index) => (
                  <th key={`period-${index}`} className="py-2 pr-3 font-medium">P{index}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {retention.cohorts.map((cohort) => (
                <tr key={cohort.cohort} className="border-b border-border/50 last:border-0">
                  <td className="py-2 pr-3 font-mono text-[11px]">{cohort.cohort}</td>
                  <td className="py-2 pr-3 tabular-nums">{cohort.users}</td>
                  {Array.from({ length: retention.periods }, (_, index) => {
                    const retained = cohort.retained[index] ?? 0
                    const share = cohort.users > 0 ? Math.round((retained / cohort.users) * 100) : 0
                    return (
                      <td key={`${cohort.cohort}-${index}`} className="py-2 pr-3 tabular-nums">
                        <span className={share > 0 ? "font-medium text-foreground" : "text-muted-foreground"}>{share}%</span>
                        <span className="ml-1 text-muted-foreground">({retained})</span>
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </SectionCard>
  )
}

function TrafficDetailCard({ summary }: { summary: ProductSummary }) {
  const hasDetail = summary.entryPages.length > 0 || summary.exitPages.length > 0 || summary.referrerUrls.length > 0
  return (
    <SectionCard
      icon={Route}
      title="Entry, exit and referrers"
      description="The page a visit started on, the page it ended on, and the full referring address where one exists."
    >
      {!hasDetail ? (
        <p className="text-sm text-muted-foreground">No page or referrer detail in this window yet.</p>
      ) : (
        <div className="grid gap-6 sm:grid-cols-2">
          <div className="min-w-0">
            <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">Entry pages</p>
            <ul className="mt-2 divide-y divide-border/70">
              {summary.entryPages.map((page) => (
                <li key={`entry-${page.path}`} className="flex min-w-0 items-center gap-3 py-2 text-xs">
                  <span className="min-w-0 flex-1 truncate font-mono">{page.path}</span>
                  <span className="shrink-0 tabular-nums text-muted-foreground">{page.sessions}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="min-w-0">
            <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">Exit pages</p>
            <ul className="mt-2 divide-y divide-border/70">
              {summary.exitPages.map((page) => (
                <li key={`exit-${page.path}`} className="flex min-w-0 items-center gap-3 py-2 text-xs">
                  <span className="min-w-0 flex-1 truncate font-mono">{page.path}</span>
                  <span className="shrink-0 tabular-nums text-muted-foreground">{page.sessions}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="min-w-0 sm:col-span-2">
            <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">Referrer addresses</p>
            {summary.referrerUrls.length === 0 ? (
              <p className="mt-2 text-xs text-muted-foreground">No external referrer was recorded.</p>
            ) : (
              <ul className="mt-2 divide-y divide-border/70">
                {summary.referrerUrls.slice(0, 8).map((referrer) => (
                  <li key={`${referrer.host}-${referrer.url}`} className="flex min-w-0 items-start gap-3 py-2 text-xs">
                    <Globe2 className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" aria-hidden />
                    <span className="min-w-0 flex-1 break-all">{referrer.url}</span>
                    <span className="shrink-0 tabular-nums text-muted-foreground">{referrer.sessions}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </SectionCard>
  )
}

function EngagementDetailCard({ summary }: { summary: ProductSummary }) {
  const { scroll, forms, engagement, heatmap, intent } = summary
  const hasDetail =
    scroll.byPage.length > 0 ||
    forms.length > 0 ||
    engagement.topRageTargets.length > 0 ||
    engagement.topDeadTargets.length > 0 ||
    heatmap.length > 0 ||
    intent.averageScore > 0

  return (
    <SectionCard
      icon={MousePointerClick}
      title="Engagement detail"
      description="How far people read, which forms they finish, where they get stuck, and the zones they press most."
    >
      {!hasDetail ? (
        <p className="text-sm text-muted-foreground">No scroll, form or click detail in this window yet.</p>
      ) : (
        <div className="grid gap-6 sm:grid-cols-2">
          {scroll.byPage.length > 0 ? (
            <div className="min-w-0">
              <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">Scroll by page</p>
              <ul className="mt-2 divide-y divide-border/70">
                {scroll.byPage.slice(0, 5).map((page) => (
                  <li key={`scroll-${page.path}`} className="flex min-w-0 items-center gap-3 py-2 text-xs">
                    <span className="min-w-0 flex-1 truncate font-mono">{page.path}</span>
                    <span className="shrink-0 tabular-nums text-muted-foreground">{page.averageDepth}% avg</span>
                    <span className="shrink-0 tabular-nums text-muted-foreground">{page.samples} reads</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {forms.length > 0 ? (
            <div className="min-w-0">
              <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">Forms</p>
              <div className="mt-2 overflow-x-auto">
                <table className="w-full min-w-[340px] border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-border/70 text-left text-muted-foreground">
                      <th className="py-1.5 pr-2 font-medium">Form</th>
                      <th className="py-1.5 pr-2 font-medium">Start</th>
                      <th className="py-1.5 pr-2 font-medium">Sent</th>
                      <th className="py-1.5 pr-2 font-medium">Left</th>
                      <th className="py-1.5 font-medium">Done</th>
                    </tr>
                  </thead>
                  <tbody>
                    {forms.slice(0, 5).map((form) => (
                      <tr key={form.id} className="border-b border-border/50 last:border-0">
                        <td className="max-w-[10rem] truncate py-1.5 pr-2 font-mono" title={form.id}>{form.id}</td>
                        <td className="py-1.5 pr-2 tabular-nums">{form.started}</td>
                        <td className="py-1.5 pr-2 tabular-nums">{form.submitted}</td>
                        <td className="py-1.5 pr-2 tabular-nums">{form.abandoned}</td>
                        <td className="py-1.5 tabular-nums">{Math.round(form.completionRate * 100)}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}

          {engagement.topRageTargets.length > 0 || engagement.topDeadTargets.length > 0 ? (
            <div className="min-w-0">
              <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">Friction</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {engagement.topRageTargets.slice(0, 4).map((target) => (
                  <Chip key={`rage-${target.label}-${target.path}`} tone="warning">
                    rage · {target.label} · {target.count}
                  </Chip>
                ))}
                {engagement.topDeadTargets.slice(0, 4).map((target) => (
                  <Chip key={`dead-${target.label}-${target.path}`} tone="danger">
                    dead · {target.label} · {target.count}
                  </Chip>
                ))}
              </div>
            </div>
          ) : null}

          {heatmap.length > 0 ? (
            <div className="min-w-0">
              <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">Hottest click zones</p>
              <ul className="mt-2 divide-y divide-border/70">
                {heatmap.slice(0, 5).map((cell) => (
                  <li key={`heat-${cell.path}-${cell.xPct}-${cell.yPct}`} className="flex min-w-0 items-center gap-3 py-2 text-xs">
                    <span className="min-w-0 flex-1 truncate font-mono">{cell.path}</span>
                    <span className="shrink-0 tabular-nums text-muted-foreground">{cell.xPct}% / {cell.yPct}%</span>
                    <span className="shrink-0 tabular-nums text-muted-foreground">{cell.count}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {intent.averageScore > 0 ? (
            <div className="min-w-0 sm:col-span-2">
              <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">Intent</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <Chip tone="primary">average {intent.averageScore}</Chip>
                <Chip tone="success">high {intent.high}</Chip>
                <Chip tone="warning">medium {intent.medium}</Chip>
                <Chip>low {intent.low}</Chip>
              </div>
            </div>
          ) : null}
        </div>
      )}
    </SectionCard>
  )
}

function TimelineCard({ timeline }: { timeline: ProductTimelineSession[] }) {
  return (
    <SectionCard
      icon={Activity}
      title="Recent sessions"
      description="A visit, event by event, in the order it happened. Open one to see the path."
    >
      {timeline.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border bg-background/40 p-4 text-sm leading-6 text-muted-foreground">
          <span className="font-medium text-foreground">No sessions yet.</span> A session appears after the snippet
          records the first page view.
        </p>
      ) : (
        <div className="flex flex-col gap-2">
          {timeline.map((session) => (
            <details key={session.sessionId} className="group rounded-xl border border-border/70 bg-background/40">
              <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1 p-3 text-xs">
                <span className="font-mono text-[11px] text-muted-foreground">{stamp(session.startedAt)}</span>
                <span className="min-w-0 flex-1 break-words font-medium">
                  {session.visitorId ?? session.userId ?? session.sessionId}
                </span>
                {session.channel ? <Chip>{session.channel}</Chip> : null}
                <span className="tabular-nums text-muted-foreground">{session.events.length} events</span>
                <span className="tabular-nums text-muted-foreground">intent {session.intentScore}</span>
              </summary>
              <ol className="border-t border-border/70 px-3 py-2">
                {session.events.map((event, index) => (
                  <li key={`${session.sessionId}-${event.timestamp}-${index}`} className="flex min-w-0 items-baseline gap-3 py-1 text-xs">
                    <span className="shrink-0 font-mono text-[10px] text-muted-foreground">
                      {new Date(event.timestamp).toISOString().slice(11, 19)}
                    </span>
                    <span className="min-w-0 flex-1 break-words">
                      {event.name}
                      {event.path ? <span className="ml-1 font-mono text-muted-foreground">{event.path}</span> : null}
                    </span>
                    {event.revenueMinor && event.currency ? (
                      <span className="shrink-0 tabular-nums text-emerald-700 dark:text-emerald-400">
                        {money(event.revenueMinor, event.currency)}
                      </span>
                    ) : null}
                  </li>
                ))}
              </ol>
            </details>
          ))}
        </div>
      )}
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
  funnel,
  retention,
  timeline,
  keysHref,
  exportHref,
}: {
  summary: ProductSummary
  comparison: ProductComparison | null
  funnel: ProductFunnel
  retention: ProductRetention
  timeline: ProductTimelineSession[]
  keysHref: string
  exportHref: string
}) {
  if (summary.sessions === 0) {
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
      {comparison ? <ComparisonCard comparison={comparison} summary={summary} /> : null}

      <CollectorHealthCard summary={summary} keysHref={keysHref} />

      <ProductAnalyticsPanel summary={summary} keysHref={keysHref} exportHref={exportHref} />

      <div className="grid gap-6 lg:grid-cols-2">
        <FunnelCard funnel={funnel} />
        <RetentionCard retention={retention} />
      </div>

      <TrafficDetailCard summary={summary} />
      <EngagementDetailCard summary={summary} />
      <TimelineCard timeline={timeline} />
    </div>
  )
}
