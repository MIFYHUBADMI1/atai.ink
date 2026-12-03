"use client"

import Link from "next/link"
import { Pause, Play, RefreshCw, TrendingUp } from "lucide-react"
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react"

import { cn } from "@/lib/utils"

import { missingCollectorSignals } from "@/lib/analytics/product/diagnostics"
import {
  reconcileComparisonWithBaseline,
  type ProductComparison,
  type ProductFunnel,
  type ProductRetention,
  type ProductTimelineSession,
} from "@/lib/analytics/product/insights"
import type { ProductSummary } from "@/lib/analytics/product/summary"
import type { PromotionImpactView } from "@/lib/types/promotions"
import {
  ANALYTICS_TEAM_ACTION_EVENT,
  nearestAnalyticsWindow,
  type AnalyticsTeamAction,
} from "@/lib/analytics/product/team-chat"

import { readAnalyticsBriefPrompt, shouldPromptAnalyticsBrief } from "@/lib/connected-business/analytics-brief-prompt"
import { analyticsIssues } from "@/lib/connected-business/analytics-fix-brief"
import { sameValue } from "@/lib/store/reconcile"
import { AnalyticsBriefHeaderButton, AnalyticsBriefModal, type AnalyticsBriefContext } from "./analytics-brief-prompt"
import { AnalyticsTeamChat } from "./analytics-team-chat"
import { BusinessAnalyticsView } from "./business-analytics"
import { PromotionGlowOverlay } from "./promotion-glow-overlay"

// The live bar re-renders every 15s for its clock; the report only re-renders
// when a poll actually returned different data.
const AnalyticsReport = memo(BusinessAnalyticsView)

/** The window switcher is a set of links, so the choice stays in the URL. */
export interface AnalyticsWindowLink {
  days: number
  href: string
}

export interface BusinessAnalyticsLiveData {
  summary: ProductSummary
  comparison: ProductComparison | null
  funnel: ProductFunnel
  retention: ProductRetention
  timeline: ProductTimelineSession[]
  /** The first paid promotion, compared with the same span before it. */
  promotion: PromotionImpactView | null
}

interface AnalyticsEnvelope {
  ok?: boolean
  data?: Partial<BusinessAnalyticsLiveData> & { summary?: ProductSummary }
  error?: { message?: string }
}

const REFRESH_MS = 15_000

function clock(ms: number): string {
  return new Date(ms).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })
}

/** Keep the promotion filter on when the founder changes the window. */
function withPromotionParam(href: string, on: boolean): string {
  if (!on) return href
  return `${href}${href.includes("?") ? "&" : "?"}promotion=1`
}

/**
 * Log exactly what the page received, in a form that can be read at a glance.
 * The raw payload is deliberately not dumped: it contains visitor and user ids.
 */
function logReceived(source: string, payload: BusinessAnalyticsLiveData, endpoint: string): void {
  const summary = payload.summary
  const missing = missingCollectorSignals(summary).map((check) => check.label)

  console.groupCollapsed(`[Atai analytics] data received · ${source} · ${clock(Date.now())}`)
  console.info("endpoint", endpoint)
  console.info(
    "window",
    `${summary.windowDays} days`,
    "· sampled",
    summary.sampled,
    "· last event",
    summary.lastEventAt ? new Date(summary.lastEventAt).toISOString() : "none",
  )
  console.table({
    sessions: summary.sessions,
    visitors: summary.visitors,
    pageViews: summary.pageViews,
    totalEvents: summary.totalEvents,
    bounceRate: summary.bounceRate,
    conversionRate: summary.conversionRate,
    medianSessionMs: summary.medianSessionMs ?? null,
  })
  console.table(summary.eventCounts)
  if (summary.topPages.length > 0) console.table(summary.topPages)
  if (summary.topClicks.length > 0) console.table(summary.topClicks)
  if (payload.timeline.length > 0) {
    console.table(
      payload.timeline.map((session) => ({
        startedAt: new Date(session.startedAt).toISOString(),
        events: session.events.length,
        channel: session.channel ?? "",
        names: session.events.map((event) => event.name).join(" → "),
      })),
    )
  }
  if (missing.length > 0) console.warn("[Atai analytics] missing core signals", missing)
  else console.info("[Atai analytics] all core signals are arriving")
  console.groupEnd()
}

export function BusinessAnalyticsLive({
  initial,
  endpoint,
  keysHref,
  exportHref,
  siteUrl,
  screenshotHref,
  businessName,
  hostname,
  businessId,
  windows = [],
  initialPromotion = false,
  promotionAvailable = false,
}: {
  initial: BusinessAnalyticsLiveData
  endpoint: string
  keysHref: string
  exportHref: string
  siteUrl?: string | null
  screenshotHref?: string | null
  businessName: string
  hostname?: string | null
  businessId: string
  /** 7/30/90-day links rendered as the toolbar's segmented control. */
  windows?: AnalyticsWindowLink[]
  /** The `?promotion=1` state the server rendered from. */
  initialPromotion?: boolean
  /** True when the business has at least one paid promotion to compare. */
  promotionAvailable?: boolean
}) {
  const [data, setData] = useState(initial)
  const [promotionOn, setPromotionOn] = useState(initialPromotion)
  const promotionOnRef = useRef(promotionOn)

  // A client navigation can land on the same analytics component with a new
  // `?promotion=1` value. The state is initialised once, so without this the
  // URL and the visible switch can disagree and the glow never mounts.
  useEffect(() => {
    setPromotionOn(initialPromotion)
    promotionOnRef.current = initialPromotion
  }, [initialPromotion])

  const promotionComparison =
    promotionOn && data.promotion
      ? reconcileComparisonWithBaseline(data.summary, data.promotion.comparison)
      : null
  const activePromotionImpact: PromotionImpactView | null =
    promotionOn && data.promotion && promotionComparison
      ? { ...data.promotion, comparison: promotionComparison }
      : null
  function writePromotionParam(next: boolean) {
    if (typeof window === "undefined") return
    const url = new URL(window.location.href)
    if (next) url.searchParams.set("promotion", "1")
    else url.searchParams.delete("promotion")
    window.history.replaceState(null, "", url.toString())
  }
  const [briefOpen, setBriefOpen] = useState(false)
  const briefDismissed = useRef(false)
  const issues = useMemo(
    () => analyticsIssues({ summary: data.summary, funnel: data.funnel, retention: data.retention }),
    [data.summary, data.funnel, data.retention],
  )
  // The report is memoised; a fresh element every render would defeat it.
  const briefAction = useMemo(
    () => (
      <div className="flex flex-wrap items-center gap-2">
        <AnalyticsBriefHeaderButton issueCount={issues.length} onOpen={() => setBriefOpen(true)} />
        <AnalyticsTeamChat businessId={businessId} hostname={hostname ?? null} summary={data.summary} />
      </div>
    ),
    [issues.length, businessId, hostname, data.summary],
  )
  const briefContext: AnalyticsBriefContext = {
    businessId,
    businessName,
    hostname: hostname ?? null,
    summary: data.summary,
    funnel: data.funnel,
    retention: data.retention,
  }
  const [auto, setAuto] = useState(true)
  const [status, setStatus] = useState<"idle" | "checking" | "error">("idle")
  const [lastCheckedAt, setLastCheckedAt] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const inFlight = useRef(false)
  const initialLogged = useRef(false)
  const dataRef = useRef(data)

  useEffect(() => {
    dataRef.current = data
  }, [data])

  useEffect(() => {
    if (initialLogged.current) return
    initialLogged.current = true
    logReceived("initial server render", initial, endpoint)
    setLastCheckedAt(Date.now())
  }, [initial, endpoint])

  const refresh = useCallback(
    async (source: "live" | "manual", opts?: { promotion?: boolean }) => {
      if (inFlight.current) return
      inFlight.current = true
      setStatus("checking")
      const includePromotion = opts?.promotion ?? (source === "manual" && promotionOnRef.current)
      const url = includePromotion
        ? `${endpoint}${endpoint.includes("?") ? "&" : "?"}promotion=1`
        : endpoint
      try {
        const response = await fetch(url, { cache: "no-store", headers: { accept: "application/json" } })
        const body = (await response.json()) as AnalyticsEnvelope
        if (!response.ok || !body.ok || !body.data?.summary) {
          throw new Error(body.error?.message || `Analytics request returned ${response.status}`)
        }
        const current = dataRef.current
        const incoming: BusinessAnalyticsLiveData = {
          summary: body.data.summary,
          comparison: body.data.comparison !== undefined ? body.data.comparison : current.comparison,
          funnel: body.data.funnel ?? current.funnel,
          retention: body.data.retention ?? current.retention,
          timeline: body.data.timeline ?? current.timeline,
          promotion: body.data.promotion !== undefined ? body.data.promotion : current.promotion,
        }
        const payload = sameValue(current, incoming) ? current : incoming
        dataRef.current = payload
        setData(payload)
        setError(null)
        setStatus("idle")
        setLastCheckedAt(Date.now())
        logReceived(source === "manual" ? "manual refresh" : "live check", payload, url)
      } catch (err) {
        const message = err instanceof Error ? err.message : "Analytics request failed"
        setError(message)
        setStatus("error")
        setLastCheckedAt(Date.now())
        console.error("[Atai analytics] live check failed", { endpoint: url, message })
      } finally {
        inFlight.current = false
      }
    },
    [endpoint],
  )

  useEffect(() => {
    promotionOnRef.current = promotionOn
  }, [promotionOn])

  // A reload of `?promotion=1` whose server render could not build the
  // comparison still opens on the toggle; ask for it once instead of leaving
  // the switch on with the ordinary window underneath.
  useEffect(() => {
    if (initialPromotion && !initial.promotion) void refresh("manual", { promotion: true })
  }, [initialPromotion, initial.promotion, refresh])

  // The promotion view is opt-in: turning it on asks for the comparison once.
  // The 15s poll keeps using the ordinary window read, and the comparison is
  // rebuilt from the live summary so the number and its delta never disagree.
  function togglePromotion() {
    const next = !promotionOn
    setPromotionOn(next)
    promotionOnRef.current = next
    writePromotionParam(next)
    if (next && !data.promotion) void refresh("manual", { promotion: true })
  }

  // A business with no paid package has nothing to measure. Close the filter
  // and remove a stale `?promotion=1` rather than leaving a switch with no data.
  useEffect(() => {
    if (promotionAvailable || !promotionOn) return
    setPromotionOn(false)
    promotionOnRef.current = false
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href)
      url.searchParams.delete("promotion")
      window.history.replaceState(null, "", url.toString())
    }
  }, [promotionAvailable, promotionOn])

  // The Analytics Team commands the same controls the founder sees: window,
  // refresh, pause, the brief and the CSV export — never a hidden path.
  const actionsRef = useRef<(action: AnalyticsTeamAction) => void>(() => {})
  actionsRef.current = (action) => {
    switch (action.type) {
      case "refresh":
        void refresh("manual")
        return
      case "pause_live":
        setAuto(false)
        return
      case "resume_live":
        setAuto(true)
        return
      case "open_brief":
        setBriefOpen(true)
        return
      case "download_csv":
        window.location.assign(exportHref)
        return
      case "set_window": {
        const days = nearestAnalyticsWindow(
          action.days,
          windows.map((item) => item.days),
        )
        const target = windows.find((item) => item.days === days)
        if (target) window.location.assign(withPromotionParam(target.href, promotionOnRef.current))
        return
      }
    }
  }

  useEffect(() => {
    const run = (event: Event) => {
      const action = (event as CustomEvent<AnalyticsTeamAction>).detail
      if (action) actionsRef.current(action)
    }
    window.addEventListener(ANALYTICS_TEAM_ACTION_EVENT, run)
    return () => window.removeEventListener(ANALYTICS_TEAM_ACTION_EVENT, run)
  }, [])

  useEffect(() => {
    if (!auto) return
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void refresh("live")
    }, REFRESH_MS)
    return () => window.clearInterval(timer)
  }, [auto, refresh])

  useEffect(() => {
    if (!auto) return
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh("live")
    }
    document.addEventListener("visibilitychange", onVisible)
    return () => document.removeEventListener("visibilitychange", onVisible)
  }, [auto, refresh])

  useEffect(() => {
    const debugWindow = window as unknown as Record<string, unknown>
    debugWindow.__ataiAnalyticsDebug = {
      endpoint,
      latest: data,
      refresh: () => refresh("manual"),
    }
  }, [data, endpoint, refresh])

  // The weekly nudge opens once per visit. A dismissal or download answers for
  // a week, and the ref stops a poll from reopening what the founder closed.
  useEffect(() => {
    if (briefOpen || briefDismissed.current) return
    if (
      shouldPromptAnalyticsBrief({
        summary: data.summary,
        funnel: data.funnel,
        retention: data.retention,
        lastPromptedAt: readAnalyticsBriefPrompt(businessId),
      })
    ) {
      setBriefOpen(true)
    }
  }, [briefOpen, businessId, data.summary, data.funnel, data.retention])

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
  const dotClass =
    status === "error" ? "bg-destructive" : !auto ? "bg-amber-500" : "bg-emerald-500 animate-pulse"

  return (
    <div className="flex flex-col gap-4">
      <PromotionGlowOverlay active={promotionOn} />
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-3.5 py-2.5">
        {windows.length > 0 ? (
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
                  href={withPromotionParam(item.href, promotionOn)}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                    active
                      ? "bg-background text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {item.days}d
                </Link>
              )
            })}
          </div>
        ) : null}

        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs">
          <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
            <span className={cn("size-1.5 rounded-full", dotClass)} aria-hidden />
            {liveLabel}
          </span>
          <span className="text-muted-foreground">{checkedLabel}</span>
          {error ? <span className="text-destructive">{error}</span> : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {promotionAvailable || data.promotion ? (
            <button
              type="button"
              role="switch"
              aria-checked={promotionOn}
              aria-label="Promotion impact"
              title="Compare this window with the day you bought your first package"
              onClick={togglePromotion}
              className={cn(
                "group relative inline-flex items-center gap-1.5 overflow-hidden rounded-full border px-3 py-1 text-xs font-medium transition-all",
                promotionOn
                  ? "border-primary/50 bg-gradient-to-r from-primary/20 via-emerald-500/15 to-primary/20 text-primary shadow-sm ring-1 ring-primary/15"
                  : "border-border text-foreground hover:border-primary/30 hover:bg-muted",
              )}
            >
              <TrendingUp className={cn("size-3.5", promotionOn && "text-primary")} aria-hidden />
              {promotionOn ? "Promotion impact active" : "View promotion impact"}
              {promotionOn ? (
                <span className="size-1.5 animate-pulse rounded-full bg-emerald-500" aria-hidden />
              ) : null}
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => void refresh("manual")}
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

      <AnalyticsBriefModal
        context={briefContext}
        issueCount={issues.length}
        open={briefOpen}
        onOpenChange={(open) => {
          if (!open) briefDismissed.current = true
          setBriefOpen(open)
        }}
      />

      {promotionOn && !data.promotion ? (
        <div
          className={cn(
            "flex items-start gap-3 rounded-2xl border p-4 motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-top-1 motion-safe:duration-300 motion-reduce:animate-none",
            status === "error"
              ? "border-destructive/30 bg-destructive/5"
              : "border-primary/25 bg-gradient-to-r from-primary/[0.07] via-card to-emerald-500/[0.06]",
          )}
        >
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary ring-1 ring-primary/15">
            <TrendingUp className={cn("size-4", status === "checking" && "animate-pulse")} aria-hidden />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-medium">
              {status === "error" ? "Promotion impact could not be loaded" : "Measuring your promotion impact…"}
            </p>
            <p className="mt-0.5 text-xs leading-5 text-muted-foreground">
              {status === "error"
                ? "The ordinary window is still shown below. Use Refresh now to ask again."
                : "Reading the baseline from the day you bought your first package. The headline numbers below will update when it is ready."}
            </p>
          </div>
        </div>
      ) : null}

      {/* Keyed by the window: switching 30 → 7 → 90 remounts the report, so the
          entrance animation replays exactly once per window change and never
          on a poll. */}
      <div key={data.summary.windowDays} className="animate-analytics-window">
        <AnalyticsReport
          summary={data.summary}
          comparison={promotionComparison ?? data.comparison}
          promotionImpact={activePromotionImpact}
          funnel={data.funnel}
          retention={data.retention}
          timeline={data.timeline}
          siteUrl={siteUrl}
          screenshotHref={screenshotHref}
          keysHref={keysHref}
          exportHref={exportHref}
          briefAction={briefAction}
        />
      </div>
    </div>
  )
}
