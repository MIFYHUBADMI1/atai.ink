"use client"

import { useState, type ReactNode } from "react"
import Link from "next/link"
import {
  ArrowRight,
  BarChart3,
  Clock3,
  Globe2,
  MousePointerClick,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react"

import { Chip } from "@/components/connected-business/page-ui"
import { buttonVariants } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { formatNumber, relativeTime } from "@/lib/client/format"
import {
  usePortfolioAnalytics,
  type AnalyticsRange,
  type PortfolioAnalyticsSummary,
} from "@/lib/client/api"
import { cn } from "@/lib/utils"

const RANGES: { days: AnalyticsRange; label: string }[] = [
  { days: 7, label: "7d" },
  { days: 30, label: "30d" },
  { days: 90, label: "90d" },
]

/**
 * Dashboard analytics summary. It reads the same portfolio endpoint as
 * /analytics, but shows only the shape of the current window: no live poll and
 * no previous-window read. The full page owns the comparison and the detail.
 */
export function AnalyticsSummaryPanel() {
  const [days, setDays] = useState<AnalyticsRange>(30)
  const { analytics, error, isLoading, isValidating, refresh } = usePortfolioAnalytics(days)

  return (
    <section aria-label="Analytics summary" className="rounded-2xl border border-border bg-card p-4 sm:p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-muted-foreground">Analytics</p>
          <h3 className="mt-1 text-lg font-semibold tracking-tight">Traffic across every application</h3>
          <p className="mt-1 max-w-2xl text-xs leading-5 text-muted-foreground">
            Visitors, sessions, pages, conversion and revenue from the applications whose analytics is being
            recorded.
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
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }, (_, index) => (
              <Skeleton key={index} className="h-24 rounded-xl" />
            ))}
          </div>
          <Skeleton className="h-40 rounded-xl" />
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
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-border bg-muted/20 px-4 py-5">
        <div className="min-w-0">
          <p className="text-sm font-medium">No applications to measure yet.</p>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">
            Build an application or connect a business, then install its analytics snippet or SDK.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/new" className={cn(buttonVariants({ size: "sm" }))}>
            Build an application
          </Link>
          <Link href="/new/existing" className={cn(buttonVariants({ variant: "outline", size: "sm" }))}>
            Connect a business
          </Link>
        </div>
      </div>
    )
  }

  if (summary.sessions === 0) {
    return (
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-border bg-muted/20 px-4 py-5">
        <div className="min-w-0">
          <p className="text-sm font-medium">No visits in the last {summary.windowDays} days.</p>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">
            Analytics is recorded per application. Check that its snippet or SDK is installed; visits appear here as
            they arrive.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/analytics" className={cn(buttonVariants({ variant: "outline", size: "sm" }))}>
            Open analytics
          </Link>
          <Link href="/projects" className={cn(buttonVariants({ variant: "ghost", size: "sm" }))}>
            Choose an application
          </Link>
        </div>
      </div>
    )
  }

  const lastSeen = summary.lastEventAt ? relativeTime(summary.lastEventAt) : null
  const conversionAvailable = summary.conversionStats.length > 0 || summary.uniqueConverters > 0
  const revenue = summary.revenue.byCurrency
  const topApplications = data.byProject
    .filter((row) => row.current.sessions > 0)
    .slice()
    .sort((a, b) => b.current.sessions - a.current.sessions)
    .slice(0, 4)
  const applicationsById = new Map(applications.map((application) => [application.projectId, application]))
  const topPages = summary.topPages.slice().sort((a, b) => b.views - a.views).slice(0, 5)
  const channels = summary.channels.slice().sort((a, b) => b.sessions - a.sessions).slice(0, 5)
  const countries = summary.geo.countries.slice().sort((a, b) => b.visitors - a.visitors).slice(0, 5)
  const devices = summary.devices.slice().sort((a, b) => b.sessions - a.sessions).slice(0, 4)
  const signals = summary.signals.slice(0, 2)

  return (
    <div className="mt-4 flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        {data.sampled ? <Chip tone="warning">Sampled read</Chip> : null}
        {lastSeen ? <span>Last visit {lastSeen}</span> : null}
        {updating ? <span className="text-muted-foreground">Updating…</span> : null}
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <SummaryTile
          label="Visitors"
          value={formatNumber(summary.visitors)}
          hint={
            summary.returningVisitors > 0
              ? `${formatNumber(summary.newVisitors)} new · ${formatNumber(summary.returningVisitors)} returning`
              : `${formatNumber(summary.newVisitors)} new visitors`
          }
          icon={<Users aria-hidden />}
        />
        <SummaryTile
          label="Sessions"
          value={formatNumber(summary.sessions)}
          hint={`${summary.pagesPerSession.toFixed(1)} pages per session`}
          icon={<MousePointerClick aria-hidden />}
        />
        <SummaryTile
          label="Page views"
          value={formatNumber(summary.pageViews)}
          hint={`${formatNumber(summary.totalEvents)} events recorded`}
          icon={<BarChart3 aria-hidden />}
        />
        <SummaryTile
          label="Bounce rate"
          value={`${Math.round(summary.bounceRate * 100)}%`}
          hint="sessions that left after one page"
          icon={<TrendingUp aria-hidden />}
        />
        <SummaryTile
          label="Conversion"
          value={conversionAvailable ? `${Math.round(summary.conversionRate * 100)}%` : "—"}
          hint={
            conversionAvailable
              ? `${formatNumber(summary.uniqueConverters)} converter${summary.uniqueConverters === 1 ? "" : "s"}`
              : "No conversion event recorded yet"
          }
          icon={<MousePointerClick aria-hidden />}
        />
        <SummaryTile
          label="Median visit"
          value={formatDuration(summary.medianSessionMs)}
          hint={summary.medianSessionMs ? "typical time on site" : "No page-leave timing recorded"}
          icon={<Clock3 aria-hidden />}
        />
        <SummaryTile
          label="Revenue"
          value={
            revenue.length === 1
              ? formatMoney(revenue[0].totalMinor, revenue[0].currency)
              : revenue.length > 1
                ? "Multiple currencies"
                : "—"
          }
          hint={
            revenue.length === 1
              ? `${formatNumber(revenue[0].conversions)} paid conversion${revenue[0].conversions === 1 ? "" : "s"}`
              : revenue.length > 1
                ? "Open analytics for each currency"
                : "No revenue attributed yet"
          }
          icon={<Wallet aria-hidden />}
        />
        <SummaryTile
          label="Applications reporting"
          value={`${formatNumber(data.projectsWithData)}/${formatNumber(applications.length)}`}
          hint={
            data.projectsWithData > 0
              ? `application${applications.length === 1 ? "" : "s"} with visits in this window`
              : "No visits in this window"
          }
          icon={<Globe2 aria-hidden />}
        />
      </div>

      <div className="grid gap-3 md:grid-cols-3">
        <SummaryList
          title="Top pages"
          rows={topPages.map((page) => ({
            key: page.path,
            label: page.path,
            value: `${formatNumber(page.views)} views`,
          }))}
          empty="No page views in this window."
        />
        <SummaryList
          title="Traffic sources"
          rows={channels.map((channel) => ({
            key: channel.channel,
            label: channelLabel(channel.channel),
            value: `${formatNumber(channel.sessions)} sessions`,
          }))}
          empty="No referral or campaign data yet."
        />
        <SummaryList
          title="Where they are"
          rows={countries.map((country) => ({
            key: country.name,
            label: country.name,
            value: `${formatNumber(country.visitors)} visitors`,
          }))}
          empty="No location data yet."
        />
      </div>

      {devices.length > 0 ? (
        <p className="text-xs text-muted-foreground">
          Devices:{" "}
          {devices.map((device) => `${deviceLabel(device.device)} ${formatNumber(device.sessions)}`).join(" · ")}
        </p>
      ) : null}

      {topApplications.length > 0 ? (
        <div className="rounded-xl border border-border bg-background/40 p-3.5">
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
            Most active applications
          </p>
          <ul className="mt-2 grid gap-1.5 sm:grid-cols-2">
            {topApplications.map((row) => {
              const application = applicationsById.get(row.projectId)
              return (
                <li key={row.projectId} className="flex min-w-0 items-center justify-between gap-3 text-sm">
                  <Link
                    href={application?.href ?? "/projects"}
                    className="min-w-0 truncate hover:underline"
                  >
                    {application?.name ?? row.projectId}
                  </Link>
                  <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                    {formatNumber(row.current.sessions)} sessions
                  </span>
                </li>
              )
            })}
          </ul>
        </div>
      ) : null}

      {signals.length > 0 ? (
        <div className="rounded-xl border border-primary/20 bg-primary/5 p-3.5">
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-primary">What the data says</p>
          <ul className="mt-2 flex flex-col gap-1 text-sm text-muted-foreground">
            {signals.map((signal, index) => (
              <li key={`${signal}-${index}`} className="flex gap-2">
                <span aria-hidden>·</span>
                <span>{signal}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {data.truncated ? (
        <p className="text-xs text-muted-foreground">
          Showing the first {applications.length} applications.{" "}
          <Link href="/analytics" className="text-primary hover:underline">
            Open analytics
          </Link>{" "}
          for the full list.
        </p>
      ) : null}
    </div>
  )
}

function SummaryTile({
  label,
  value,
  hint,
  icon,
}: {
  label: string
  value: ReactNode
  hint: string
  icon: ReactNode
}) {
  return (
    <div className="rounded-xl border border-border bg-background/40 p-3.5">
      <div className="flex items-center justify-between gap-2">
        <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">{label}</p>
        <span className="shrink-0 text-muted-foreground [&_svg]:size-3.5">{icon}</span>
      </div>
      <p className="mt-2 break-words text-2xl font-semibold tabular-nums tracking-tight">{value}</p>
      <p className="mt-1 text-xs leading-5 text-muted-foreground">{hint}</p>
    </div>
  )
}

function SummaryList({
  title,
  rows,
  empty,
}: {
  title: string
  rows: Array<{ key: string; label: string; value: string }>
  empty: string
}) {
  return (
    <div className="rounded-xl border border-border bg-background/40 p-3.5">
      <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">{title}</p>
      {rows.length === 0 ? (
        <p className="mt-2 text-xs text-muted-foreground">{empty}</p>
      ) : (
        <ul className="mt-2 flex flex-col gap-1.5">
          {rows.map((row) => (
            <li key={row.key} className="flex min-w-0 items-center justify-between gap-3 text-sm">
              <span className="min-w-0 truncate" title={row.label}>
                {row.label}
              </span>
              <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{row.value}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function formatDuration(ms?: number): string {
  if (!ms || ms <= 0) return "—"
  const seconds = Math.round(ms / 1000)
  if (seconds < 60) return `${seconds}s`
  const minutes = Math.floor(seconds / 60)
  const remainingSeconds = seconds % 60
  if (minutes < 60) return remainingSeconds ? `${minutes}m ${remainingSeconds}s` : `${minutes}m`
  const hours = Math.floor(minutes / 60)
  const remainingMinutes = minutes % 60
  return remainingMinutes ? `${hours}h ${remainingMinutes}m` : `${hours}h`
}

function formatMoney(minor: number, currency: string): string {
  const amount = (minor / 100).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
  return currency ? `${currency.toUpperCase()} ${amount}` : amount
}

function channelLabel(channel: string): string {
  return channel === "direct" ? "Direct" : channel.charAt(0).toUpperCase() + channel.slice(1)
}

function deviceLabel(device: string): string {
  return device.charAt(0).toUpperCase() + device.slice(1)
}
