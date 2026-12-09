"use client"

import Link from "next/link"
import { BarChart3, Pause, Play, RefreshCw } from "lucide-react"
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react"

import { BusinessAnalyticsView } from "@/components/connected-business/business-analytics"
import { Chip, SectionCard } from "@/components/connected-business/page-ui"
import { buttonVariants } from "@/components/ui/button"
import {
  compareSummaries,
  type ProductComparison,
  type ProductFunnel,
  type ProductRetention,
  type ProductTimelineSession,
} from "@/lib/analytics/product/insights"
import { emptyProductSummary, type ProductSummary } from "@/lib/analytics/product/summary"
import type { PortfolioApplication, PortfolioProjectAnalytics } from "@/lib/analytics/product/portfolio-types"
import { sameValue } from "@/lib/store/reconcile"
import { cn } from "@/lib/utils"

import { PortfolioApplicationsTable } from "./portfolio-applications-table"

const REFRESH_MS = 15_000

export interface AnalyticsWindowLink {
  days: number
  href: string
}

export interface PortfolioAnalyticsLiveData {
  summary: ProductSummary
  /** Kept from the server render so a live current number can rebuild its delta. */
  previousSummary: ProductSummary | null
  comparison: ProductComparison | null
  funnel: ProductFunnel
  retention: ProductRetention
  timeline: ProductTimelineSession[]
  byProject: PortfolioProjectAnalytics[]
  sampled: boolean
}

interface Envelope {
  ok?: boolean
  data?: Partial<PortfolioAnalyticsLiveData> & {
    summary?: ProductSummary
    applications?: PortfolioApplication[]
  }
  error?: { message?: string }
}

function clock(ms: number): string {
  return new Date(ms).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })
}

/**
 * Keep the page-load comparison while refreshing the current numbers.
 * The live endpoint deliberately does not read the previous window, so a
 * project that was present at page load keeps its delta; a new project starts
 * without one rather than showing a comparison that was never measured.
 */
function mergeByProject(
  incoming: PortfolioProjectAnalytics[] | undefined,
  current: PortfolioProjectAnalytics[],
  sampled: boolean,
): PortfolioProjectAnalytics[] {
  if (!incoming) return current
  const prior = new Map(current.map((row) => [row.projectId, row]))
  const incomingIds = new Set(incoming.map((row) => row.projectId))
  const merged = incoming.map((row) => {
    const previous = prior.get(row.projectId)
    const priorSummary = previous?.previous ?? row.previous
    return {
      projectId: row.projectId,
      current: row.current,
      previous: priorSummary,
      // Rebuild the delta against the live current side so the number and its
      // percentage always describe the same read. No page-load comparison
      // means no delta, even though `previous` is an empty summary.
      comparison: previous?.comparison ? compareSummaries(row.current, priorSummary) : row.comparison,
    }
  })
  // A project that had visits at page load and none in the live read still
  // has a result to show; dropping the row would hide the decline. A sampled
  // read cannot prove the quiet, so the table labels the missing row instead.
  const quiet = sampled
    ? []
    : current
        .filter((row) => !incomingIds.has(row.projectId))
        .map((row) => {
          const nowSummary = emptyProductSummary(row.current.windowDays)
          return {
            projectId: row.projectId,
            current: nowSummary,
            previous: row.previous,
            comparison: row.comparison ? compareSummaries(nowSummary, row.previous) : null,
          }
        })
  return [...merged, ...quiet]
}

function QuietWindow({ windowDays, hadPrevious }: { windowDays: number; hadPrevious: boolean }) {
  return (
    <SectionCard
      icon={BarChart3}
      title={`No visits in the last ${windowDays} days`}
      description={
        hadPrevious
          ? "Your applications recorded visits in the previous window. The table below shows the change; open an application to see its history."
          : "Your applications recorded visits earlier in this view. The table below shows each application's last event; open one to see its history."
      }
    >
      <Link href="/projects" className={buttonVariants({ variant: "outline", size: "sm" })}>
        Choose an application
      </Link>
    </SectionCard>
  )
}

function PortfolioEmpty({ applications }: { applications: PortfolioApplication[] }) {
  return (
    <SectionCard
      icon={BarChart3}
      title="No visits recorded across your applications yet"
      description="Analytics is recorded per application. Install the snippet or SDK in the app you want to measure; the first visit appears within a minute."
    >
      <div className="flex flex-wrap items-center gap-2">
        <Link href="/projects" className={buttonVariants({ variant: "default", size: "sm" })}>
          Choose an application
        </Link>
        <Link href="/docs" className={buttonVariants({ variant: "outline", size: "sm" })}>
          Read the setup guide
        </Link>
      </div>
      {applications.length > 0 ? (
        <p className="mt-3 text-xs leading-5 text-muted-foreground">
          The table below shows every application and where to create or check its browser key.
        </p>
      ) : null}
    </SectionCard>
  )
}

export function PortfolioAnalyticsLive({
  initial,
  endpoint,
  exportHref,
  applications,
  windows,
  comparisonPanel,
}: {
  initial: PortfolioAnalyticsLiveData
  endpoint: string
  exportHref: string
  applications: PortfolioApplication[]
  windows: AnalyticsWindowLink[]
  comparisonPanel?: ReactNode
}) {
  const [data, setData] = useState(initial)
  const [apps, setApps] = useState(applications)
  const dataRef = useRef(data)
  const [auto, setAuto] = useState(true)
  const [status, setStatus] = useState<"idle" | "checking" | "error">("idle")
  const [lastCheckedAt, setLastCheckedAt] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const inFlight = useRef(false)
  const initialLogged = useRef(false)
  // A window can be quiet without the portfolio being new. Remember that this
  // view has shown visits so an empty window is not described as "no visits
  // recorded yet".
  const hasEverSeenVisits = useRef(
    initial.summary.sessions > 0 || initial.byProject.some((row) => row.previous.totalEvents > 0),
  )

  useEffect(() => {
    dataRef.current = data
  }, [data])

  useEffect(() => {
    setApps((current) => (sameValue(current, applications) ? current : applications))
  }, [applications])

  // The server render already carries a fresh read; say when it was checked
  // instead of leaving "Waiting for first check" on screen until the first poll.
  useEffect(() => {
    if (initialLogged.current) return
    initialLogged.current = true
    setLastCheckedAt(Date.now())
  }, [])

  const refresh = useCallback(async () => {
    if (inFlight.current) return
    inFlight.current = true
    setStatus("checking")
    try {
      const response = await fetch(endpoint, { cache: "no-store", headers: { accept: "application/json" } })
      const body = (await response.json()) as Envelope
      if (!response.ok || !body.ok || !body.data?.summary) {
        throw new Error(body.error?.message || `Analytics request returned ${response.status}`)
      }
      const current = dataRef.current
      if (body.data.summary.sessions > 0) hasEverSeenVisits.current = true
      const incoming: PortfolioAnalyticsLiveData = {
        summary: body.data.summary,
        previousSummary: current.previousSummary,
        // The live read does not ask for the previous window, so the previous
        // summary comes from the server render. Rebuild the aggregate delta
        // against the live current side rather than leaving a stale number.
        comparison: current.previousSummary
          ? compareSummaries(body.data.summary, current.previousSummary)
          : body.data.comparison ?? current.comparison,
        funnel: body.data.funnel ?? current.funnel,
        retention: body.data.retention ?? current.retention,
        timeline: body.data.timeline ?? current.timeline,
        byProject: mergeByProject(
          body.data.byProject,
          current.byProject,
          body.data.sampled ?? current.sampled,
        ),
        sampled: body.data.sampled ?? current.sampled,
      }
      const payload = sameValue(current, incoming) ? current : incoming
      dataRef.current = payload
      setData(payload)
      const incomingApplications = body.data.applications
      if (incomingApplications) {
        setApps((current) => (sameValue(current, incomingApplications) ? current : incomingApplications))
      }
      setError(null)
      setStatus("idle")
      setLastCheckedAt(Date.now())
    } catch (err) {
      setError(err instanceof Error ? err.message : "Analytics request failed")
      setStatus("error")
      setLastCheckedAt(Date.now())
    } finally {
      inFlight.current = false
    }
  }, [endpoint])

  useEffect(() => {
    if (!auto) return
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void refresh()
    }, REFRESH_MS)
    return () => window.clearInterval(timer)
  }, [auto, refresh])

  useEffect(() => {
    if (!auto) return
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh()
    }
    document.addEventListener("visibilitychange", onVisible)
    return () => document.removeEventListener("visibilitychange", onVisible)
  }, [auto, refresh])

  useEffect(() => {
    const debugWindow = window as unknown as Record<string, unknown>
    debugWindow.__ataiPortfolioAnalyticsDebug = {
      endpoint,
      latest: data,
      applications: apps,
      refresh,
    }
  }, [apps, data, endpoint, refresh])

  const liveLabel =
    status === "checking"
      ? "Checking for new events…"
      : status === "error"
        ? "Live check failed"
        : auto
          ? "Live · every 15s"
          : "Live paused"
  const checkedLabel = lastCheckedAt
    ? `${auto ? "Checked" : "Last checked"} ${clock(lastCheckedAt)}`
    : "Waiting for first check"
  const dotClass = status === "error" ? "bg-destructive" : !auto ? "bg-amber-500" : "bg-emerald-500 animate-pulse"

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-3.5 py-2.5">
        <div
          role="group"
          aria-label="Window"
          className="inline-flex items-center rounded-lg border border-border bg-muted/40 p-0.5"
        >
          {windows.map((item) => {
            const active = item.days === data.summary.windowDays
            return (
              <Link
                key={item.days}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                  active ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {item.days}d
              </Link>
            )
          })}
        </div>

        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs">
          <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
            <span className={cn("size-1.5 rounded-full", dotClass)} aria-hidden />
            {liveLabel}
          </span>
          <span className="text-muted-foreground">{checkedLabel}</span>
          {error ? <span className="text-destructive">{error}</span> : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void refresh()}
            disabled={status === "checking"}
            className="inline-flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-50"
          >
            <RefreshCw className={cn("size-3.5", status === "checking" && "animate-spin")} aria-hidden />
            Refresh now
          </button>
          <button
            type="button"
            onClick={() => setAuto((current) => !current)}
            aria-pressed={!auto}
            className="inline-flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:bg-muted"
          >
            {auto ? <Pause className="size-3.5" aria-hidden /> : <Play className="size-3.5" aria-hidden />}
            {auto ? "Pause live" : "Resume live"}
          </button>
        </div>
      </div>

      {data.summary.sessions === 0 ? (
        hasEverSeenVisits.current ? (
          <QuietWindow
            windowDays={data.summary.windowDays}
            hadPrevious={data.byProject.some((row) => row.previous.totalEvents > 0)}
          />
        ) : (
          <PortfolioEmpty applications={apps} />
        )
      ) : (
        <BusinessAnalyticsView
          summary={data.summary}
          comparison={data.comparison}
          funnel={data.funnel}
          retention={data.retention}
          timeline={data.timeline}
          keysHref="/projects"
          exportHref={exportHref}
          briefAction={
            <Chip>
              {apps.length} application{apps.length === 1 ? "" : "s"}
            </Chip>
          }
        />
      )}

      {comparisonPanel}

      <PortfolioApplicationsTable
        applications={apps}
        byProject={data.byProject}
        summary={data.summary}
        comparison={data.comparison}
        sampled={data.sampled}
        windowDays={data.summary.windowDays}
      />
    </div>
  )
}
