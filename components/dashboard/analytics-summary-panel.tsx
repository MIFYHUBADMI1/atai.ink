"use client"

import { useState, type ReactNode } from "react"
import Link from "next/link"
import dynamic from "next/dynamic"
import {
  ArrowRight,
  BarChart3,
  Globe2,
  MousePointerClick,
  Route,
  type LucideIcon,
} from "lucide-react"

import {
  DistributionDonut,
  HorizontalBarChart,
  type BarDatum,
  type DonutSlice,
} from "@/components/connected-business/analytics-charts"
import { Chip } from "@/components/connected-business/page-ui"
import { LockedSection } from "@/components/billing/locked-feature"
import { isPlanLimitCode } from "@/lib/client/plan-limit"
import { VisitorCountriesList } from "@/components/connected-business/visitor-countries-list"
import { buildVisitorCountryRows } from "@/components/connected-business/visitor-geo"
import { buttonVariants } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { formatCompactNumber, relativeTime } from "@/lib/client/format"
import {
  usePortfolioAnalytics,
  type AnalyticsRange,
  type PortfolioAnalyticsSummary,
} from "@/lib/client/api"
import type { ProductSummary } from "@/lib/analytics/product/summary"
import { cn } from "@/lib/utils"

function count(value: number): string {
  return formatCompactNumber(value, { plus: true })
}

// The globe is a large map module; keep it out of the dashboard's first chunk.
const VisitorWorldMap = dynamic(
  () => import("@/components/connected-business/visitor-world-map").then((mod) => mod.VisitorWorldMap),
  {
    ssr: false,
    loading: () => <div className="h-[160px] rounded-xl border border-dashed border-cyan-500/20 bg-muted/20" aria-hidden />,
  },
)

const RANGES: { days: AnalyticsRange; label: string }[] = [
  { days: 7, label: "7d" },
  { days: 30, label: "30d" },
  { days: 90, label: "90d" },
]

/**
 * The dashboard's first-glance analytics. It is deliberately smaller than
 * /analytics: four numbers, then the three questions a founder asks first —
 * where visits come from, which paths they take, and where they are. The full
 * page owns the comparison, live polling and every other section.
 */
export function AnalyticsSummaryPanel() {
  const [days, setDays] = useState<AnalyticsRange>(30)
  const { analytics, error, isLoading, isValidating, refresh } = usePortfolioAnalytics(days)
  const apiError = error as (Error & { status?: number; code?: string }) | undefined

  if (apiError?.status === 402 && isPlanLimitCode(apiError.code)) {
    return <LockedSection feature="Analytics" requiredPlan="Premium Starter" />
  }

  return (
    <section aria-label="Analytics summary" className="rounded-2xl border border-border bg-card p-4 sm:p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-muted-foreground">Analytics</p>
          <h3 className="mt-1 text-lg font-semibold tracking-tight">At a glance</h3>
          <p className="mt-1 max-w-2xl text-xs leading-5 text-muted-foreground">
            Where visits come from, the paths they take, and the markets they reach.
          </p>
        </div>
        <div className="flex flex-col items-start gap-2 sm:items-end">
          <div
            role="group"
            aria-label="Analytics window"
            className="inline-flex rounded-lg border border-border bg-background p-0.5"
          >
            {RANGES.map((range) => (
              <button
                key={range.days}
                type="button"
                onClick={() => setDays(range.days)}
                aria-pressed={days === range.days}
                className={cn(
                  "rounded-md px-3 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  days === range.days
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {range.label}
              </button>
            ))}
          </div>
          <Link href="/analytics" className="inline-flex items-center gap-1 text-xs text-primary hover:underline">
            Full analytics <ArrowRight className="size-3" aria-hidden />
          </Link>
        </div>
      </div>

      {error ? (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm">
          <div className="min-w-0">
            <p className="font-medium">We couldn't load your analytics summary.</p>
            <p className="mt-1 text-muted-foreground">
              {error.message || "Check your connection and refresh the page."}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void refresh()}
            className={cn(buttonVariants({ variant: "outline", size: "sm" }), "shrink-0")}
          >
            Try again
          </button>
        </div>
      ) : null}

      {isLoading && !analytics ? (
        <div className="mt-4 flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {Array.from({ length: 4 }, (_, index) => (
              <Skeleton key={index} className="h-20 rounded-xl" />
            ))}
          </div>
          <div className="grid gap-3 lg:grid-cols-3">
            {Array.from({ length: 3 }, (_, index) => (
              <Skeleton key={index} className="h-56 rounded-xl" />
            ))}
          </div>
        </div>
      ) : analytics ? (
        <AnalyticsSummaryView data={analytics} updating={isValidating} />
      ) : null}
    </section>
  )
}

export function AnalyticsSummaryView({
  data,
  updating = false,
}: {
  data: PortfolioAnalyticsSummary
  updating?: boolean
}) {
  const { summary, applications } = data

  if (applications.length === 0) {
    return (
      <AnalyticsEmptyState
        title="Your analytics story starts with the first visit."
        body="Build an application or connect a business, then install its snippet or SDK. This space will fill with the channels, paths and places your visitors come from."
        primaryHref="/new"
        primaryLabel="Build an application"
        secondaryHref="/new/existing"
        secondaryLabel="Connect a business"
      />
    )
  }

  if (summary.sessions === 0) {
    return (
      <AnalyticsEmptyState
        title="A quiet window, for now."
        body={`Your ${applications.length === 1 ? "application has" : `${applications.length} applications have`} recorded no visits in the last ${summary.windowDays} days. Check that the snippet or SDK is installed; visits appear here as they arrive.`}
        primaryHref="/analytics"
        primaryLabel="Open analytics"
        secondaryHref="/projects"
        secondaryLabel="Choose an application"
      />
    )
  }

  const lastSeen = summary.lastEventAt ? relativeTime(summary.lastEventAt) : null

  return (
    <div className="mt-4 flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        {data.sampled ? <Chip tone="warning">Sampled read</Chip> : null}
        {lastSeen ? <span>Last visit {lastSeen}</span> : null}
        {updating ? <span>Updating…</span> : null}
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <MiniStat label="Visitors" value={count(summary.visitors)} hint={`${count(summary.newVisitors)} new`} />
        <MiniStat label="Sessions" value={count(summary.sessions)} hint={`${summary.pagesPerSession.toFixed(1)} pages/session`} />
        <MiniStat label="Page views" value={count(summary.pageViews)} hint={`${count(summary.totalEvents)} events`} />
        <MiniStat label="Bounce rate" value={`${Math.round(summary.bounceRate * 100)}%`} hint="single-page visits" />
      </div>

      <div className="grid gap-3 lg:grid-cols-3">
        <AnalyticsCard
          icon={Globe2}
          title="Where visits come from"
          description="Sessions grouped by channel, referrer or device — whichever the snippet recorded."
        >
          <SourcesSummary summary={summary} />
        </AnalyticsCard>
        <AnalyticsCard
          icon={Route}
          title="Audience and paths"
          description="Where visits happen, the routes they take, and the events the app records."
        >
          <PathsSummary summary={summary} />
        </AnalyticsCard>
        <AnalyticsCard
          icon={Globe2}
          title="Where they are"
          description="Visitors by country, with the map and the markets that drive it."
        >
          <GeoSummary summary={summary} />
        </AnalyticsCard>
      </div>
    </div>
  )
}

function MiniStat({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className="rounded-xl border border-border bg-background/40 px-3.5 py-3">
      <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">{label}</p>
      <p className="mt-1.5 text-xl font-semibold tabular-nums tracking-tight">{value}</p>
      <p className="text-[10px] text-muted-foreground">{hint}</p>
    </div>
  )
}

function AnalyticsCard({
  icon: Icon,
  title,
  description,
  children,
}: {
  icon: LucideIcon
  title: string
  description: string
  children: ReactNode
}) {
  return (
    <div className="flex min-w-0 flex-col rounded-xl border border-border bg-background/40 p-3.5">
      <div className="flex items-start gap-2.5">
        <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary ring-1 ring-primary/15">
          <Icon className="size-3.5" aria-hidden />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-semibold tracking-tight">{title}</p>
          <p className="mt-0.5 text-[11px] leading-4 text-muted-foreground">{description}</p>
        </div>
      </div>
      <div className="mt-3 min-w-0 flex-1">{children}</div>
    </div>
  )
}

function MiniEmpty({
  icon: Icon,
  title,
  body,
}: {
  icon: LucideIcon
  title: string
  body: string
}) {
  return (
    <div className="flex h-full min-h-28 flex-col items-center justify-center rounded-xl border border-dashed border-border bg-muted/20 px-3 py-5 text-center">
      <span className="grid size-8 place-items-center rounded-full bg-primary/10 text-primary">
        <Icon className="size-3.5" aria-hidden />
      </span>
      <p className="mt-2 text-xs font-medium">{title}</p>
      <p className="mt-1 max-w-[17rem] text-[11px] leading-4 text-muted-foreground">{body}</p>
    </div>
  )
}

function SourcesSummary({ summary }: { summary: ProductSummary }) {
  const slices = sourceSlices(summary)
  if (slices.length === 0) {
    return (
      <MiniEmpty
        icon={Globe2}
        title="No acquisition detail yet"
        body="A referrer or UTM tag on the first visit fills this chart."
      />
    )
  }

  return (
    <div className="flex flex-col gap-3">
      <DistributionDonut
        slices={slices}
        centerLabel="visits"
        centerValue={count(summary.sessions)}
        size={132}
      />
      {summary.devices.length > 0 ? (
        <p className="border-t border-border/70 pt-2.5 text-[10px] leading-4 text-muted-foreground">
          Devices:{" "}
          {summary.devices
            .slice(0, 3)
            .map((device) => `${deviceLabel(device.device)} ${count(device.sessions)}`)
            .join(" · ")}
        </p>
      ) : null}
    </div>
  )
}

function PathsSummary({ summary }: { summary: ProductSummary }) {
  const pages: BarDatum[] = summary.topPages
    .slice()
    .sort((a, b) => b.views - a.views)
    .slice(0, 4)
    .map((page) => ({ label: page.path, value: page.views }))
  const journey = summary.journeys[0]
  const events = [...summary.conversions, ...summary.customEvents].slice(0, 4)

  if (pages.length === 0 && !journey && events.length === 0) {
    return (
      <MiniEmpty
        icon={Route}
        title="No paths recorded yet"
        body="The first page view starts this map."
      />
    )
  }

  return (
    <div className="flex h-full flex-col gap-3">
      {pages.length > 0 ? <HorizontalBarChart data={pages} height={116} unit="views" /> : null}
      {journey ? (
        <div className="border-t border-border/70 pt-2.5">
          <div className="flex items-baseline justify-between gap-2">
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">A usual path</p>
            <span className="text-[10px] text-muted-foreground">{count(journey.sessions)} visits</span>
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-1">
            {journey.steps.map((step, index) => (
              <span key={`${step}-${index}`} className="inline-flex min-w-0 items-center gap-1">
                {index > 0 ? (
                  <span className="text-muted-foreground/50" aria-hidden>
                    ›
                  </span>
                ) : null}
                <span className="max-w-[8.5rem] truncate rounded bg-muted px-1.5 py-0.5 font-mono text-[10px]">
                  {step}
                </span>
              </span>
            ))}
          </div>
        </div>
      ) : null}
      {events.length > 0 ? (
        <div className="border-t border-border/70 pt-2.5">
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">Events</p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {events.map((event, index) => (
              <Chip key={`${event.name}-${index}`}>
                <MousePointerClick className="size-3" aria-hidden />
                <span className="max-w-[8rem] truncate">{event.name}</span> · {count(event.count)}
              </Chip>
            ))}
          </div>
        </div>
      ) : null}
      <p className="mt-auto flex items-center justify-between gap-2 border-t border-border/70 pt-2 text-[10px] text-muted-foreground">
        <span>{pages.length > 0 ? "Where visits happen" : "No page paths yet"}</span>
        <Link href="/analytics" className="shrink-0 text-primary hover:underline">
          See every path
        </Link>
      </p>
    </div>
  )
}

function GeoSummary({ summary }: { summary: ProductSummary }) {
  const [activeCode, setActiveCode] = useState<string | null>(null)
  const rows = buildVisitorCountryRows(summary.geo.countries, summary.visitors)
  const select = (code: string) => setActiveCode((current) => (current === code ? null : code))

  if (rows.length === 0) {
    return (
      <MiniEmpty
        icon={Globe2}
        title="No location recorded yet"
        body="The map fills when the snippet sends a country from the edge."
      />
    )
  }

  const located = rows.reduce((sum, row) => sum + row.visitors, 0)

  return (
    <div className="flex flex-col gap-3">
      <div className="relative overflow-hidden rounded-xl border border-cyan-500/15 bg-[#050c17]">
        <div className="relative flex items-center justify-between gap-2 px-2.5 pt-2">
          <span className="inline-flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.14em] text-cyan-200/70">
            <Globe2 className="size-3" aria-hidden />
            {count(located)} located · {rows.length} {rows.length === 1 ? "country" : "countries"}
          </span>
          <span className="font-mono text-[9px] text-cyan-100/50">last {summary.windowDays}d</span>
        </div>
        <div className="relative p-1">
          <VisitorWorldMap
            rows={rows}
            activeCode={activeCode}
            selectedCode={activeCode}
            onHover={setActiveCode}
            onSelect={select}
            view="globe"
            heightClassName="h-[160px]"
          />
        </div>
      </div>
      <VisitorCountriesList
        rows={rows}
        limit={3}
        activeCode={activeCode}
        selectedCode={activeCode}
        onHover={setActiveCode}
        onSelect={select}
      />
    </div>
  )
}

function AnalyticsEmptyState({
  title,
  body,
  primaryHref,
  primaryLabel,
  secondaryHref,
  secondaryLabel,
}: {
  title: string
  body: string
  primaryHref: string
  primaryLabel: string
  secondaryHref: string
  secondaryLabel: string
}) {
  return (
    <div className="relative mt-4 overflow-hidden rounded-2xl border border-dashed border-border bg-gradient-to-br from-primary/10 via-card to-card p-6 sm:p-8">
      <div
        aria-hidden
        className="pointer-events-none absolute -right-12 -top-14 size-44 rounded-full bg-primary/10 blur-2xl"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -bottom-16 -left-10 size-40 rounded-full bg-emerald-500/10 blur-2xl"
      />
      <div className="relative flex flex-col items-center text-center">
        <span className="grid size-12 place-items-center rounded-2xl bg-primary/10 text-primary ring-1 ring-primary/15">
          <BarChart3 className="size-5" aria-hidden />
        </span>
        <h4 className="mt-3 max-w-md text-base font-semibold tracking-tight text-balance">{title}</h4>
        <p className="mt-1 max-w-md text-xs leading-5 text-muted-foreground">{body}</p>
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <Link href={primaryHref} className={cn(buttonVariants({ size: "sm" }))}>
            {primaryLabel}
            <ArrowRight className="size-3.5" aria-hidden />
          </Link>
          <Link href={secondaryHref} className={cn(buttonVariants({ variant: "outline", size: "sm" }))}>
            {secondaryLabel}
          </Link>
        </div>
        <div className="mt-5 flex w-full max-w-xs items-end justify-center gap-1.5 opacity-60" aria-hidden>
          {[28, 48, 36, 64, 42, 54, 32].map((height, index) => (
            <span
              key={index}
              className={cn(
                "w-6 rounded-t-md",
                index % 3 === 0 ? "bg-primary/25" : index % 3 === 1 ? "bg-emerald-500/20" : "bg-amber-500/20",
              )}
              style={{ height }}
            />
          ))}
        </div>
      </div>
    </div>
  )
}

function sourceSlices(summary: ProductSummary): DonutSlice[] {
  if (summary.channels.length > 0) {
    return summary.channels.slice(0, 5).map((channel) => ({
      name: channelLabel(channel.channel),
      value: channel.sessions,
    }))
  }
  if (summary.referrers.length > 0) {
    return summary.referrers.slice(0, 5).map((referrer) => ({
      name: referrer.host,
      value: referrer.sessions,
    }))
  }
  return summary.devices.slice(0, 5).map((device) => ({
    name: deviceLabel(device.device),
    value: device.sessions,
  }))
}

function channelLabel(channel: string): string {
  return channel === "direct" ? "Direct" : channel.charAt(0).toUpperCase() + channel.slice(1)
}

function deviceLabel(device: string): string {
  return device.charAt(0).toUpperCase() + device.slice(1)
}
