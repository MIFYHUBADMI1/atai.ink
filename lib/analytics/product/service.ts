import "server-only"

import { analyticsEventsCol } from "@/lib/db/collections"
import { isDemoProjectId } from "@/lib/demo/constants"
import type { AnalyticsEventDoc } from "@/lib/types/db"
import { promotionBaselineRange } from "@/lib/types/promotions"
import {
  demoAnalyticsScaleForProject,
  scalePageDiagnostics,
  scaleProductFunnel,
  scaleProductRetention,
  scaleProductSummary,
} from "./demo-scale"
import {
  emptyProductSummary,
  summariseProduct,
  type ProductEvent,
  type ProductSummary,
} from "./summary"
import type { PortfolioAnalyticsSummary } from "./portfolio-summary"
import type { MultiBusinessComparison, PortfolioProjectAnalytics } from "./portfolio-types"
import { MAX_COMPARISON_BUSINESSES, buildMultiBusinessComparison } from "./multi-business"
import { defaultFunnel } from "./page-params"
import { buildPageDiagnostics, type ProductPageDiagnostic } from "./page-diagnostics"
import {
  buildFunnel,
  buildRetention,
  buildTimeline,
  compareSummaries,
  type ProductComparison,
  type ProductFunnel,
  type ProductFunnelStep,
  type ProductQueryFilter,
  type ProductRetention,
  type ProductTimelineSession,
} from "./insights"

/**
 * Read a project's product analytics for a window.
 *
 * The read is capped and newest-first: a project with a million events in the
 * window must not turn a page render into an unbounded scan. When the cap is
 * hit the summary says `sampled: true`, so the founder is told the number is a
 * floor rather than being shown a precise-looking lie.
 */

const DAY_MS = 24 * 60 * 60 * 1000
const MAX_EVENTS = 20_000
/** A portfolio read is one query for every application, so it gets its own cap. */
const MAX_PORTFOLIO_EVENTS = 50_000
const DEFAULT_WINDOW_DAYS = 30

const PROJECTION = {
  _id: 0,
  kind: 1,
  name: 1,
  path: 1,
  sessionId: 1,
  visitorId: 1,
  userId: 1,
  device: 1,
  referrer: 1,
  referrerHost: 1,
  utm: 1,
  channel: 1,
  firstTouch: 1,
  geo: 1,
  durationMs: 1,
  scrollDepth: 1,
  form: 1,
  rageClick: 1,
  deadClick: 1,
  clickPosition: 1,
  revenueMinor: 1,
  currency: 1,
  element: 1,
  properties: 1,
  timestamp: 1,
} as const

export interface ProductReadOptions {
  windowDays?: number
  now?: number
  filter?: ProductQueryFilter
  /** Cap for query/export reads; summary reads always use the summary cap. */
  limit?: number
  /**
   * An explicit range, used by the promotion comparison. It overrides
   * `windowDays` so a promotion older than the 90-day page window can still be
   * compared with the same length of time before it. The event cap still
   * applies.
   */
  range?: { since: number; until: number }
}

export interface ProductReadResult {
  events: AnalyticsEventDoc[]
  sampled: boolean
  since: number
  until: number
  windowDays: number
}

function clampWindow(days: number): number {
  return Math.max(1, Math.min(90, Math.floor(days)))
}

function mongoFilter(projectId: string | string[], since: number, until: number, filter: ProductQueryFilter = {}) {
  const query: Record<string, unknown> = {
    projectId: Array.isArray(projectId) ? { $in: projectId } : projectId,
    timestamp: { $gte: Math.max(since, filter.from ?? since), $lte: Math.min(until, filter.to ?? until) },
  }
  if (filter.path) query.path = filter.path
  if (filter.event) query.name = filter.event
  if (filter.device) query.device = filter.device
  if (filter.channel) query.channel = filter.channel
  if (filter.country) query["geo.country"] = filter.country
  if (filter.referrerHost) query.referrerHost = filter.referrerHost
  if (filter.userId) query.userId = filter.userId
  if (filter.visitorId) query.visitorId = filter.visitorId
  if (filter.sessionId) query.sessionId = filter.sessionId
  return query
}

export async function readProductEvents(projectId: string, options: ProductReadOptions = {}): Promise<ProductReadResult> {
  const now = options.range?.until ?? options.now ?? Date.now()
  const days = options.range
    ? Math.max(1, Math.ceil((options.range.until - options.range.since) / DAY_MS))
    : clampWindow(options.windowDays ?? DEFAULT_WINDOW_DAYS)
  const since = options.range?.since ?? now - days * DAY_MS
  const until = options.range?.until ?? now
  const limit = Math.max(1, Math.min(MAX_EVENTS, Math.floor(options.limit ?? MAX_EVENTS)))

  const col = await analyticsEventsCol()
  const docs = await col
    .find(mongoFilter(projectId, since, until, options.filter), { projection: PROJECTION })
    .sort({ timestamp: -1 })
    .limit(limit + 1)
    .toArray()

  const sampled = docs.length > limit
  return {
    events: (sampled ? docs.slice(0, limit) : docs) as AnalyticsEventDoc[],
    sampled,
    since,
    until,
    windowDays: days,
  }
}

export async function getProductAnalytics(
  projectId: string,
  windowDays: number = DEFAULT_WINDOW_DAYS,
  now: number = Date.now(),
  filter: ProductQueryFilter = {},
): Promise<ProductSummary> {
  const read = await readProductEvents(projectId, { windowDays, now, filter })
  const summary = summariseProduct(read.events, {
    windowDays: read.windowDays,
    since: read.since,
    sampled: read.sampled,
  })
  return scaleProductSummary(summary, demoAnalyticsScaleForProject(projectId))
}

export type { PortfolioAnalyticsSummary } from "./portfolio-summary"

/**
 * The portfolio's total visits and page views in one aggregate.
 *
 * Reading each project's events to summarise them would load up to 20k rows per
 * business into the server render; this groups in the database instead. The
 * session key mirrors `sessionKeyOf` (session, then visitor, then anonymous)
 * and a session is counted per project, so two businesses with the same
 * session id are not merged into one visit.
 */
export async function getPortfolioAnalyticsSummary(
  projectIds: string[],
  windowDays: number = DEFAULT_WINDOW_DAYS,
  now: number = Date.now(),
): Promise<PortfolioAnalyticsSummary> {
  const ids = [...new Set(projectIds.filter((id) => Boolean(id)))]
  const days = clampWindow(windowDays)
  if (ids.length === 0) return { sessions: 0, pageViews: 0, windowDays: days, projects: 0 }

  const since = now - days * DAY_MS
  const col = await analyticsEventsCol()
  const rows = await col
    .aggregate<{ _id: string; sessions: number; pageViews: number }>([
      { $match: { projectId: { $in: ids }, timestamp: { $gte: since, $lte: now } } },
      {
        $project: {
          projectId: 1,
          sessionKey: {
            $cond: [
              { $gt: [{ $ifNull: ["$sessionId", ""] }, ""] },
              "$sessionId",
              {
                $cond: [
                  { $gt: [{ $ifNull: ["$visitorId", ""] }, ""] },
                  "$visitorId",
                  "anonymous",
                ],
              },
            ],
          },
          isPageView: {
            $and: [
              {
                $eq: [
                  {
                    $cond: [
                      { $gt: [{ $ifNull: ["$kind", ""] }, ""] },
                      "$kind",
                      "$name",
                    ],
                  },
                  "page_view",
                ],
              },
              { $gt: [{ $ifNull: ["$path", ""] }, ""] },
            ],
          },
        },
      },
      {
        $group: {
          _id: { projectId: "$projectId", sessionKey: "$sessionKey" },
          pageViews: { $sum: { $cond: ["$isPageView", 1, 0] } },
        },
      },
      {
        $group: {
          _id: "$_id.projectId",
          sessions: { $sum: 1 },
          pageViews: { $sum: "$pageViews" },
        },
      },
    ])
    .toArray()

  const totals = (rows as Array<{ _id: string; sessions: number; pageViews: number }>).reduce(
    (sum, row) => {
      const factor = demoAnalyticsScaleForProject(row._id)
      return {
        sessions: sum.sessions + Math.round(Number(row.sessions ?? 0) * factor),
        pageViews: sum.pageViews + Math.round(Number(row.pageViews ?? 0) * factor),
      }
    },
    { sessions: 0, pageViews: 0 },
  )

  return {
    ...totals,
    windowDays: days,
    projects: ids.length,
  }
}

// ─── Portfolio read (every application in one query) ────────────────────────

export interface PortfolioReadResult {
  rows: Array<{ projectId: string; event: ProductEvent }>
  sampled: boolean
  since: number
  until: number
  windowDays: number
}

/**
 * Read every application's events for one window.
 *
 * This is the portfolio twin of `readProductEvents`: one indexed query with a
 * global cap, newest first. The cap is a portfolio-wide bound, so a founder
 * with fifty busy applications does not turn one page render into a million
 * rows. `sampled` is true when the cap was hit and every number is a floor.
 *
 * Session and visitor ids are prefixed with the project id before the read
 * model sees them. Two applications can legitimately use the same id (a shared
 * snippet or a copied environment), and merging those visits would under-count
 * the portfolio.
 */
export async function readPortfolioProductEvents(
  projectIds: string[],
  options: ProductReadOptions = {},
): Promise<PortfolioReadResult> {
  const ids = [...new Set(projectIds.filter((id) => Boolean(id)))]
  const now = options.range?.until ?? options.now ?? Date.now()
  const days = options.range
    ? Math.max(1, Math.ceil((options.range.until - options.range.since) / DAY_MS))
    : clampWindow(options.windowDays ?? DEFAULT_WINDOW_DAYS)
  const since = options.range?.since ?? now - days * DAY_MS
  const until = options.range?.until ?? now
  const limit = Math.max(1, Math.min(MAX_PORTFOLIO_EVENTS, Math.floor(options.limit ?? MAX_PORTFOLIO_EVENTS)))

  if (ids.length === 0) return { rows: [], sampled: false, since, until, windowDays: days }

  const col = await analyticsEventsCol()
  const docs = await col
    .find(mongoFilter(ids, since, until, options.filter), { projection: { ...PROJECTION, projectId: 1 } })
    .sort({ timestamp: -1 })
    .limit(limit + 1)
    .toArray()

  const sampled = docs.length > limit
  const rows = (sampled ? docs.slice(0, limit) : docs).map((doc) => {
    const projectId = String((doc as { projectId?: string }).projectId ?? "")
    const event = doc as unknown as ProductEvent
    return {
      projectId,
      event: {
        ...event,
        sessionId: event.sessionId ? `${projectId}:${event.sessionId}` : undefined,
        visitorId: event.visitorId ? `${projectId}:${event.visitorId}` : undefined,
      },
    }
  })

  return { rows, sampled, since, until, windowDays: days }
}

export interface PortfolioProductAnalytics {
  summary: ProductSummary
  byProject: Array<{ projectId: string; summary: ProductSummary }>
  sampled: boolean
  since: number
  until: number
  windowDays: number
  projectsWithData: number
}

function summarisePortfolioRead(
  read: PortfolioReadResult,
): Pick<PortfolioProductAnalytics, "summary" | "byProject"> {
  const events = read.rows.map((row) => row.event)
  const summary = summariseProduct(events, {
    windowDays: read.windowDays,
    since: read.since,
    sampled: read.sampled,
  })

  const groups = new Map<string, ProductEvent[]>()
  for (const row of read.rows) {
    const group = groups.get(row.projectId)
    if (group) group.push(row.event)
    else groups.set(row.projectId, [row.event])
  }

  const byProject = [...groups.entries()].map(([projectId, group]) => ({
    projectId,
    summary: summariseProduct(group, {
      windowDays: read.windowDays,
      since: read.since,
      sampled: read.sampled,
    }),
  }))

  return { summary, byProject }
}

/** The combined summary and each application's slice from one event read. */
export async function getPortfolioProductAnalytics(
  projectIds: string[],
  windowDays: number = DEFAULT_WINDOW_DAYS,
  now: number = Date.now(),
  filter: ProductQueryFilter = {},
): Promise<PortfolioProductAnalytics> {
  const read = await readPortfolioProductEvents(projectIds, { windowDays, now, filter })
  const { summary, byProject } = summarisePortfolioRead(read)
  const allDemo = projectIds.length > 0 && projectIds.every(isDemoProjectId)
  return {
    summary: scaleProductSummary(summary, allDemo ? demoAnalyticsScaleForProject(projectIds[0]) : 1),
    byProject: byProject.map((row) => ({
      ...row,
      summary: scaleProductSummary(row.summary, demoAnalyticsScaleForProject(row.projectId)),
    })),
    sampled: read.sampled,
    since: read.since,
    until: read.until,
    windowDays: read.windowDays,
    projectsWithData: byProject.length,
  }
}

export interface PortfolioAnalyticsOptions {
  windowDays?: number
  now?: number
  /** Read the previous window too, for KPI deltas and per-application comparisons. */
  compare?: boolean
  /** Omit to let the bundle choose a default from the measured summary. */
  funnelSteps?: ProductFunnelStep[]
  retention?: { unit?: "day" | "week"; periods?: number }
  timelineLimit?: number
  scope?: "session" | "visitor"
}

export interface PortfolioAnalyticsBundle {
  summary: ProductSummary
  /** The aggregate for the window before this one; null when no comparison ran. */
  previousSummary: ProductSummary | null
  byProject: PortfolioProjectAnalytics[]
  comparison: ProductComparison | null
  funnel: ProductFunnel
  retention: ProductRetention
  timeline: ProductTimelineSession[]
  sampled: boolean
  since: number
  until: number
  windowDays: number
  projectsWithData: number
}

/**
 * Everything the portfolio analytics page shows, from one current read (and
 * one previous read only when a comparison was asked for). The summary,
 * per-application rows, funnel, retention and timeline all come from the same
 * events, so they cannot disagree.
 */
export async function getPortfolioAnalyticsBundle(
  projectIds: string[],
  options: PortfolioAnalyticsOptions = {},
): Promise<PortfolioAnalyticsBundle> {
  const days = clampWindow(options.windowDays ?? DEFAULT_WINDOW_DAYS)
  const now = options.now ?? Date.now()

  const [currentRead, previousRead] = await Promise.all([
    readPortfolioProductEvents(projectIds, { windowDays: days, now }),
    options.compare
      ? readPortfolioProductEvents(projectIds, { windowDays: days, now: now - days * DAY_MS })
      : Promise.resolve(null),
  ])

  const current = summarisePortfolioRead(currentRead)
  const previous = previousRead ? summarisePortfolioRead(previousRead) : null
  const allDemo = projectIds.length > 0 && projectIds.every(isDemoProjectId)
  const demoScale = allDemo ? demoAnalyticsScaleForProject(projectIds[0]) : 1
  const currentSummary = scaleProductSummary(current.summary, demoScale)
  const previousSummary = previous ? scaleProductSummary(previous.summary, demoScale) : null

  const currentByProject = new Map(current.byProject.map((row) => [row.projectId, row.summary]))
  const previousByProject = new Map(previous?.byProject.map((row) => [row.projectId, row.summary]) ?? [])
  // An application that was busy last window and quiet this one is a real
  // result, not an absent row: keep it with an empty current side so the
  // table can show the decline instead of "not reporting yet".
  const measuredProjectIds = new Set([...currentByProject.keys(), ...previousByProject.keys()])

  const byProject: PortfolioProjectAnalytics[] = [...measuredProjectIds].map((projectId) => {
    const factor = demoAnalyticsScaleForProject(projectId)
    const nowSummary = scaleProductSummary(currentByProject.get(projectId) ?? emptyProductSummary(days), factor)
    const prior = scaleProductSummary(previousByProject.get(projectId) ?? emptyProductSummary(days), factor)
    return {
      projectId,
      current: nowSummary,
      previous: prior,
      comparison: previous ? compareSummaries(nowSummary, prior) : null,
    }
  })

  const events = currentRead.rows.map((row) => row.event)
  const funnelSteps =
    options.funnelSteps && options.funnelSteps.length > 0
      ? options.funnelSteps
      : defaultFunnel(currentSummary)

  return {
    summary: currentSummary,
    previousSummary,
    byProject,
    comparison: previousSummary ? compareSummaries(currentSummary, previousSummary) : null,
    funnel: scaleProductFunnel(
      buildFunnel(events, funnelSteps, { scope: options.scope, sampled: currentRead.sampled }),
      demoScale,
    ),
    retention: scaleProductRetention(
      buildRetention(events, {
        unit: options.retention?.unit,
        periods: options.retention?.periods,
        sampled: currentRead.sampled,
      }),
      demoScale,
    ),
    timeline: buildTimeline(events, { limit: options.timelineLimit }),
    sampled: currentRead.sampled,
    since: currentRead.since,
    until: currentRead.until,
    windowDays: currentRead.windowDays,
    projectsWithData: current.byProject.length,
  }
}

/**
 * Compare a chosen set of businesses against each other and their own previous
 * window. The aggregate is read from the same selected ids, so the totals and
 * the rows describe one portfolio slice rather than the whole account.
 */
export async function getMultiBusinessComparison(
  projectIds: string[],
  options: { windowDays?: number; now?: number } = {},
): Promise<MultiBusinessComparison> {
  const ids = [...new Set(projectIds.filter(Boolean))].slice(0, MAX_COMPARISON_BUSINESSES)
  const days = clampWindow(options.windowDays ?? DEFAULT_WINDOW_DAYS)
  const now = options.now ?? Date.now()

  if (ids.length === 0) {
    const empty = emptyProductSummary(days)
    return buildMultiBusinessComparison({
      projectIds: [],
      current: empty,
      previous: empty,
      currentByProject: new Map(),
      previousByProject: new Map(),
      sampled: false,
      since: now - days * DAY_MS,
      until: now,
    })
  }

  const [currentRead, previousRead] = await Promise.all([
    readPortfolioProductEvents(ids, { windowDays: days, now }),
    readPortfolioProductEvents(ids, { windowDays: days, now: now - days * DAY_MS }),
  ])
  const current = summarisePortfolioRead(currentRead)
  const previous = summarisePortfolioRead(previousRead)
  const allDemo = ids.every(isDemoProjectId)
  const demoScale = allDemo ? demoAnalyticsScaleForProject(ids[0]) : 1

  return buildMultiBusinessComparison({
    projectIds: ids,
    current: scaleProductSummary(current.summary, demoScale),
    previous: scaleProductSummary(previous.summary, demoScale),
    currentByProject: new Map(
      current.byProject.map((row) => [
        row.projectId,
        scaleProductSummary(row.summary, demoAnalyticsScaleForProject(row.projectId)),
      ]),
    ),
    previousByProject: new Map(
      previous.byProject.map((row) => [
        row.projectId,
        scaleProductSummary(row.summary, demoAnalyticsScaleForProject(row.projectId)),
      ]),
    ),
    sampled: currentRead.sampled || previousRead.sampled,
    since: currentRead.since,
    until: currentRead.until,
  })
}

export interface ProductAnalyticsReport {
  summary: ProductSummary
  pages: ProductPageDiagnostic[]
  sampled: boolean
  since: number
  until: number
  windowDays: number
}

/**
 * One read for the surfaces that need both the site summary and page-level
 * diagnosis. Reading the events twice would let the two halves disagree.
 */
export async function getProductAnalyticsReport(
  projectId: string,
  windowDays: number = DEFAULT_WINDOW_DAYS,
  now: number = Date.now(),
): Promise<ProductAnalyticsReport> {
  const read = await readProductEvents(projectId, { windowDays, now })
  const factor = demoAnalyticsScaleForProject(projectId)
  return {
    summary: scaleProductSummary(
      summariseProduct(read.events, {
        windowDays: read.windowDays,
        since: read.since,
        sampled: read.sampled,
      }),
      factor,
    ),
    pages: scalePageDiagnostics(buildPageDiagnostics(read.events), factor),
    sampled: read.sampled,
    since: read.since,
    until: read.until,
    windowDays: read.windowDays,
  }
}

export async function getProductComparison(
  projectId: string,
  windowDays: number = DEFAULT_WINDOW_DAYS,
  now: number = Date.now(),
  filter: ProductQueryFilter = {},
): Promise<{ current: ProductSummary; previous: ProductSummary; comparison: ProductComparison }> {
  const days = clampWindow(windowDays)
  const current = await getProductAnalytics(projectId, days, now, filter)
  const previousUntil = now - days * DAY_MS
  const previous = await getProductAnalytics(projectId, days, previousUntil, filter)
  return { current, previous, comparison: compareSummaries(current, previous) }
}

/** One summary for an explicit range; used by the promotion comparison. */
export async function getProductAnalyticsRange(
  projectId: string,
  since: number,
  until: number,
  filter: ProductQueryFilter = {},
): Promise<ProductSummary> {
  const read = await readProductEvents(projectId, { range: { since, until }, filter })
  return scaleProductSummary(
    summariseProduct(read.events, {
      windowDays: read.windowDays,
      since: read.since,
      sampled: read.sampled,
    }),
    demoAnalyticsScaleForProject(projectId),
  )
}

/**
 * The promotion impact: the page's current window compared with the same-length
 * window ending on the day the first package was bought. The baseline is fixed,
 * so the comparison keeps working after the package ends and after a later
 * package is bought. The current summary can be passed in when the caller has
 * already read it, which keeps the page and the API to one extra read.
 */
export async function getPromotionBaselineComparison(
  projectId: string,
  baselineAt: number,
  windowDays: number = DEFAULT_WINDOW_DAYS,
  now: number = Date.now(),
  filter: ProductQueryFilter = {},
  current?: ProductSummary,
): Promise<{ days: number; comparison: ProductComparison }> {
  const range = promotionBaselineRange(baselineAt, windowDays, now)
  const [currentSummary, baseline] = await Promise.all([
    current
      ? Promise.resolve(current)
      : getProductAnalyticsRange(projectId, range.current.since, range.current.until, filter),
    getProductAnalyticsRange(projectId, range.previous.since, range.previous.until, filter),
  ])
  return { days: range.days, comparison: compareSummaries(currentSummary, baseline) }
}

export async function getProductFunnel(
  projectId: string,
  steps: ProductFunnelStep[],
  options: ProductReadOptions & { scope?: "session" | "visitor" } = {},
): Promise<ProductFunnel> {
  const read = await readProductEvents(projectId, options)
  return buildFunnel(read.events, steps, { scope: options.scope, sampled: read.sampled })
}

export async function getProductRetention(
  projectId: string,
  options: ProductReadOptions & { unit?: "day" | "week"; periods?: number } = {},
): Promise<ProductRetention> {
  const read = await readProductEvents(projectId, options)
  return buildRetention(read.events, { unit: options.unit, periods: options.periods, sampled: read.sampled })
}

export async function getProductTimeline(
  projectId: string,
  options: ProductReadOptions & { limit?: number } = {},
): Promise<ProductTimelineSession[]> {
  const read = await readProductEvents(projectId, options)
  return buildTimeline(read.events, { limit: options.limit })
}

/** Raw, already-normalized rows for a query/export. No credentials, no IP. */
export async function getProductEventRows(projectId: string, options: ProductReadOptions = {}): Promise<ProductReadResult> {
  return readProductEvents(projectId, options)
}

/**
 * Has this project ever recorded an analytics event?
 *
 * A cheap existence check for onboarding: one indexed lookup, stopped after the
 * first match, so a roadmap render never scans a project's event history.
 */
export async function hasAnalyticsEvents(projectId: string): Promise<boolean> {
  const col = await analyticsEventsCol()
  const count = await col.countDocuments({ projectId }, { limit: 1 })
  return count > 0
}

/** How the snippet is installed, in one string a founder can paste. */
export function collectorSnippet(publishableKey: string, origin = "https://atai.ink"): string {
  return `<script defer src="${origin}/atai-analytics.js" data-atai-key="${publishableKey}"></script>`
}
