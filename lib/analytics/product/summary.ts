/**
 * Product analytics — the read model.
 *
 * A founder does not want a table of events. They want to know which pages
 * people reach, where they stop, what they press, which campaign brought them,
 * what they bought, and which single page to fix first. This module turns a
 * window of events into exactly that, and it is pure: given the same events it
 * always says the same thing, so every number on screen can be reproduced in a
 * test.
 *
 * Two honesty rules run through it:
 *   - a number is either measured or absent; a page with no sessions is not
 *     "0% exit", it is not in the list;
 *   - `signals` only says something the events support. When there is not
 *     enough data to say anything, it says that instead of inventing advice.
 */

import type { DeviceKind, ProductEventKind } from "./normalize"
import {
  channelFor,
  type AnalyticsFirstTouch,
  type AnalyticsForm,
  type AnalyticsGeo,
  type AnalyticsUtm,
} from "./attribution"

/** The fields the read model needs; `AnalyticsEventDoc` is a superset. */
export interface ProductEvent {
  kind?: ProductEventKind
  name: string
  path?: string
  sessionId?: string
  visitorId?: string
  userId?: string
  device?: DeviceKind
  referrer?: string
  referrerHost?: string
  utm?: AnalyticsUtm
  channel?: string
  firstTouch?: AnalyticsFirstTouch
  geo?: AnalyticsGeo
  durationMs?: number
  scrollDepth?: number
  form?: AnalyticsForm
  rageClick?: boolean
  deadClick?: boolean
  clickPosition?: { xPct: number; yPct: number }
  revenueMinor?: number
  currency?: string
  element?: { role?: string; label?: string }
  properties?: Record<string, string | number | boolean>
  timestamp: number
}

export interface ProductPageStat {
  path: string
  views: number
  visitors: number
  /** Sessions that ended on this page. */
  exits: number
  /** Median time spent on the page, when the collector reported it. */
  medianMs?: number
}

export interface ProductClickStat {
  label: string
  role?: string
  path: string
  count: number
}

export interface ProductDayStat {
  date: string
  pageViews: number
  events: number
  sessions: number
  visitors: number
}

export interface ProductJourney {
  /** Up to three consecutive pages, in order. */
  steps: string[]
  sessions: number
}

export interface ProductAttributionStat {
  channel: string
  sessions: number
  visitors: number
}

export interface ProductCampaignStat {
  source?: string
  medium?: string
  campaign?: string
  channel: string
  sessions: number
  visitors: number
}

export interface ProductReferrerUrlStat {
  host: string
  url: string
  sessions: number
  visitors: number
}

export interface ProductGeoStat {
  name: string
  sessions: number
  visitors: number
}

export interface ProductRevenueCurrency {
  currency: string
  totalMinor: number
  conversions: number
}

export interface ProductRevenueSummary {
  /** Only set when every paid conversion used the same currency. */
  totalMinor?: number
  currency?: string
  byCurrency: ProductRevenueCurrency[]
  /** Only set for a single-currency window. */
  averageOrderValueMinor?: number
}

export interface ProductConversionStat {
  name: string
  count: number
  visitors: number
  revenueMinor: number
  currency?: string
}

export interface ProductScrollStat {
  samples: number
  averageDepth?: number
  p50Depth?: number
  p90Depth?: number
  byPage: Array<{ path: string; samples: number; averageDepth: number }>
}

export interface ProductFormStat {
  id: string
  started: number
  submitted: number
  abandoned: number
  errors: number
  completionRate: number
}

export interface ProductEngagement {
  rageClicks: number
  deadClicks: number
  topRageTargets: Array<{ label: string; path: string; count: number }>
  topDeadTargets: Array<{ label: string; path: string; count: number }>
}

export interface ProductHeatmapCell {
  path: string
  xPct: number
  yPct: number
  count: number
}

export interface ProductIntent {
  averageScore: number
  high: number
  medium: number
  low: number
}

export interface ProductSummary {
  windowDays: number
  since: number
  /** True when the window held more events than the read cap; numbers are a floor. */
  sampled: boolean
  /** Every usable event in the window, not only page views. */
  totalEvents: number
  /** Timestamp of the newest usable event, when the window has one. */
  lastEventAt?: number
  pageViews: number
  sessions: number
  visitors: number
  /** Visitors seen in more than one session inside the window. */
  returningVisitors: number
  newVisitors: number
  /** Mean pages per session. */
  pagesPerSession: number
  /** Median pages per session — the typical visit, not the average. */
  medianPagesPerSession: number
  /** Share of sessions that ended after a single page view (0–1). */
  bounceRate: number
  medianSessionMs?: number
  topPages: ProductPageStat[]
  entryPages: Array<{ path: string; sessions: number }>
  exitPages: Array<{ path: string; sessions: number }>
  topClicks: ProductClickStat[]
  daily: ProductDayStat[]
  devices: Array<{ device: string; sessions: number }>
  referrers: Array<{ host: string; sessions: number }>
  /** Sessions that arrived with no external referrer (typed, bookmarked, app). */
  directSessions: number
  journeys: ProductJourney[]
  /** Every event name and its count, including page_view/click/page_leave. */
  eventCounts: Array<{ name: string; count: number }>
  customEvents: Array<{ name: string; count: number }>
  /** Events the app explicitly recorded as a conversion. */
  conversions: Array<{ name: string; count: number }>
  /** Plain-language findings, strongest first. Empty when data is too thin. */
  signals: string[]

  // ── Attribution, revenue and engagement ──────────────────────────────────
  channels: ProductAttributionStat[]
  firstTouchChannels: ProductAttributionStat[]
  campaigns: ProductCampaignStat[]
  referrerUrls: ProductReferrerUrlStat[]
  geo: {
    countries: ProductGeoStat[]
    regions: ProductGeoStat[]
    cities: ProductGeoStat[]
  }
  revenue: ProductRevenueSummary
  conversionStats: ProductConversionStat[]
  uniqueConverters: number
  /** Unique converters divided by unique visitors (0–1). */
  conversionRate: number
  scroll: ProductScrollStat
  forms: ProductFormStat[]
  engagement: ProductEngagement
  heatmap: ProductHeatmapCell[]
  intent: ProductIntent
}

const MAX_TOP_PAGES = 8
const MAX_TOP_CLICKS = 8
const MAX_JOURNEYS = 5
const MAX_DAILY_DAYS = 90
const MAX_GEO_ROWS = 8
const MAX_CAMPAIGNS = 8
const MAX_HEATMAP_CELLS = 120
/** Below this many sessions, a percentage is noise and no signal is offered. */
const MIN_SESSIONS_FOR_SIGNAL = 3

const HIGH_INTENT_PATH = /\/(pricing|checkout|signup|register|demo|contact|book|subscribe)/i

function median(values: number[]): number | undefined {
  if (values.length === 0) return undefined
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 0 ? Math.round((sorted[mid - 1] + sorted[mid]) / 2) : sorted[mid]
}

function percentile(values: number[], p: number): number | undefined {
  if (values.length === 0) return undefined
  const sorted = [...values].sort((a, b) => a - b)
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1))
  return sorted[index]
}

function dayKey(timestamp: number): string {
  return new Date(timestamp).toISOString().slice(0, 10)
}

function kindOf(event: ProductEvent): ProductEventKind {
  return event.kind ?? (event.name === "page_view" ? "page_view" : event.name === "click" ? "click" : "custom")
}

function percent(part: number, whole: number): number {
  if (whole <= 0) return 0
  return Math.round((part / whole) * 100)
}

function sessionKeyOf(event: ProductEvent): string {
  return event.sessionId || event.visitorId || "anonymous"
}

function visitorKeyOf(event: ProductEvent): string | undefined {
  return event.visitorId || event.userId
}

function attributionOf(event: ProductEvent): { channel: string; utm?: AnalyticsUtm; referrer?: string; referrerHost?: string } {
  return {
    channel: event.channel || channelFor(event.utm, event.referrerHost, event.referrer),
    ...(event.utm ? { utm: event.utm } : {}),
    ...(event.referrer ? { referrer: event.referrer } : {}),
    ...(event.referrerHost ? { referrerHost: event.referrerHost } : {}),
  }
}

/** A per-visitor intent score, from behaviour the events actually recorded. */
export function intentScoreFor(events: ProductEvent[]): number {
  const paths = new Set(events.filter((event) => kindOf(event) === "page_view" && event.path).map((event) => event.path as string))
  const sessions = new Set(events.map(sessionKeyOf))
  let score = 0
  if (events.some((event) => kindOf(event) === "conversion")) score += 40
  if (events.some((event) => typeof event.revenueMinor === "number" && event.revenueMinor > 0)) score += 15
  for (const path of paths) if (HIGH_INTENT_PATH.test(path)) score += 12
  if (sessions.size > 1) score += 10
  const maxScroll = Math.max(0, ...events.map((event) => event.scrollDepth ?? 0))
  if (maxScroll >= 75) score += 5
  return Math.min(100, score)
}

function intentBand(score: number): "high" | "medium" | "low" {
  if (score >= 45) return "high"
  if (score >= 20) return "medium"
  return "low"
}

/**
 * Summarise a window of events. Events may arrive in any order; anything
 * without a usable timestamp is ignored rather than counted as "now".
 */
export function summariseProduct(
  events: ProductEvent[],
  options: { windowDays: number; since: number; sampled?: boolean },
): ProductSummary {
  const windowDays = Math.max(1, Math.min(MAX_DAILY_DAYS, Math.floor(options.windowDays)))
  const since = options.since

  const usable = events
    .filter((event) => Number.isFinite(event.timestamp) && event.timestamp >= since)
    .sort((a, b) => a.timestamp - b.timestamp)

  const visitors = new Set<string>()
  const sessions = new Map<string, ProductEvent[]>()
  const pageViewsByPath = new Map<string, { views: number; visitors: Set<string>; exits: number; durations: number[] }>()
  const clicks = new Map<string, ProductClickStat>()
  const daily = new Map<string, { pageViews: number; events: number; sessions: Set<string>; visitors: Set<string> }>()
  const devices = new Map<string, Set<string>>()
  const referrers = new Map<string, Set<string>>()
  const eventCounts = new Map<string, number>()
  const customEvents = new Map<string, number>()
  const conversions = new Map<string, number>()
  const channels = new Map<string, { sessions: Set<string>; visitors: Set<string> }>()
  const sessionAttributions = new Map<string, ReturnType<typeof attributionOf>>()
  const firstTouchChannels = new Map<string, { sessions: Set<string>; visitors: Set<string> }>()
  const campaigns = new Map<string, { source?: string; medium?: string; campaign?: string; channel: string; sessions: Set<string>; visitors: Set<string> }>()
  const referrerUrls = new Map<string, { host: string; url: string; sessions: Set<string>; visitors: Set<string> }>()
  const countries = new Map<string, { sessions: Set<string>; visitors: Set<string> }>()
  const regions = new Map<string, { sessions: Set<string>; visitors: Set<string> }>()
  const cities = new Map<string, { sessions: Set<string>; visitors: Set<string> }>()
  const conversionVisitors = new Set<string>()
  const conversionStats = new Map<string, { count: number; visitors: Set<string>; revenueMinor: number; currency?: string }>()
  const scrollSamples: number[] = []
  const scrollByPage = new Map<string, number[]>()
  const forms = new Map<string, { started: number; submitted: number; abandoned: number; errors: number }>()
  const rageTargets = new Map<string, { label: string; path: string; count: number }>()
  const deadTargets = new Map<string, { label: string; path: string; count: number }>()
  const heatmap = new Map<string, ProductHeatmapCell>()
  const visitorEvents = new Map<string, ProductEvent[]>()
  const revenueByCurrency = new Map<string, { totalMinor: number; conversions: number }>()

  let pageViews = 0
  let totalEvents = 0
  let rageClicks = 0
  let deadClicks = 0

  for (const event of usable) {
    const sessionKey = sessionKeyOf(event)
    const visitorKey = visitorKeyOf(event)
    const kind = kindOf(event)
    totalEvents++
    eventCounts.set(event.name, (eventCounts.get(event.name) ?? 0) + 1)
    if (event.visitorId) visitors.add(event.visitorId)
    if (visitorKey) {
      const list = visitorEvents.get(visitorKey) ?? []
      list.push(event)
      visitorEvents.set(visitorKey, list)
    }

    if (!sessions.has(sessionKey)) sessions.set(sessionKey, [])
    sessions.get(sessionKey)?.push(event)

    const attribution = attributionOf(event)
    const existingAttribution = sessionAttributions.get(sessionKey)
    // One channel per visit, not per event: a paid landing followed by a click
    // must not also count as direct. A later non-direct signal upgrades a
    // session that started without one.
    const sessionAttribution =
      !existingAttribution || (existingAttribution.channel === "direct" && attribution.channel !== "direct")
        ? attribution
        : existingAttribution
    sessionAttributions.set(sessionKey, sessionAttribution)
    const channelSet = channels.get(sessionAttribution.channel) ?? { sessions: new Set<string>(), visitors: new Set<string>() }
    channelSet.sessions.add(sessionKey)
    if (event.visitorId) channelSet.visitors.add(event.visitorId)
    channels.set(sessionAttribution.channel, channelSet)

    if (event.firstTouch?.channel) {
      const firstSet = firstTouchChannels.get(event.firstTouch.channel) ?? { sessions: new Set<string>(), visitors: new Set<string>() }
      firstSet.sessions.add(sessionKey)
      if (event.visitorId) firstSet.visitors.add(event.visitorId)
      firstTouchChannels.set(event.firstTouch.channel, firstSet)
    }

    if (sessionAttribution.utm?.source || sessionAttribution.utm?.campaign) {
      const key = `${sessionAttribution.utm.source ?? ""}\u0000${sessionAttribution.utm.medium ?? ""}\u0000${sessionAttribution.utm.campaign ?? ""}\u0000${sessionAttribution.channel}`
      const campaign = campaigns.get(key) ?? {
        ...(sessionAttribution.utm.source ? { source: sessionAttribution.utm.source } : {}),
        ...(sessionAttribution.utm.medium ? { medium: sessionAttribution.utm.medium } : {}),
        ...(sessionAttribution.utm.campaign ? { campaign: sessionAttribution.utm.campaign } : {}),
        channel: sessionAttribution.channel,
        sessions: new Set<string>(),
        visitors: new Set<string>(),
      }
      campaign.sessions.add(sessionKey)
      if (event.visitorId) campaign.visitors.add(event.visitorId)
      campaigns.set(key, campaign)
    }

    if (sessionAttribution.referrer) {
      const host = sessionAttribution.referrerHost || "unknown"
      const key = `${host}\u0000${sessionAttribution.referrer}`
      const referrer = referrerUrls.get(key) ?? { host, url: sessionAttribution.referrer, sessions: new Set<string>(), visitors: new Set<string>() }
      referrer.sessions.add(sessionKey)
      if (event.visitorId) referrer.visitors.add(event.visitorId)
      referrerUrls.set(key, referrer)
    }

    const geo = event.geo
    if (geo?.country) {
      const set = countries.get(geo.country) ?? { sessions: new Set<string>(), visitors: new Set<string>() }
      set.sessions.add(sessionKey)
      if (event.visitorId) set.visitors.add(event.visitorId)
      countries.set(geo.country, set)
    }
    if (geo?.region) {
      const set = regions.get(geo.region) ?? { sessions: new Set<string>(), visitors: new Set<string>() }
      set.sessions.add(sessionKey)
      if (event.visitorId) set.visitors.add(event.visitorId)
      regions.set(geo.region, set)
    }
    if (geo?.city) {
      const set = cities.get(geo.city) ?? { sessions: new Set<string>(), visitors: new Set<string>() }
      set.sessions.add(sessionKey)
      if (event.visitorId) set.visitors.add(event.visitorId)
      cities.set(geo.city, set)
    }

    if (event.device) {
      const set = devices.get(event.device) ?? new Set<string>()
      set.add(sessionKey)
      devices.set(event.device, set)
    }
    if (event.referrerHost) {
      const set = referrers.get(event.referrerHost) ?? new Set<string>()
      set.add(sessionKey)
      referrers.set(event.referrerHost, set)
    }

    const day = daily.get(dayKey(event.timestamp)) ?? {
      pageViews: 0,
      events: 0,
      sessions: new Set<string>(),
      visitors: new Set<string>(),
    }
    day.events++
    day.sessions.add(sessionKey)
    if (event.visitorId) day.visitors.add(event.visitorId)

    if (kind === "page_view" && event.path) {
      pageViews++
      day.pageViews++
      const stat = pageViewsByPath.get(event.path) ?? { views: 0, visitors: new Set<string>(), exits: 0, durations: [] }
      stat.views++
      if (event.visitorId) stat.visitors.add(event.visitorId)
      pageViewsByPath.set(event.path, stat)
    } else if (kind === "click") {
      const label = event.element?.label ?? event.element?.role ?? "unlabelled"
      const key = `${event.path ?? "?"}\u0000${label}`
      const existing = clicks.get(key)
      if (existing) existing.count++
      else {
        clicks.set(key, {
          label,
          ...(event.element?.role ? { role: event.element.role } : {}),
          path: event.path ?? "?",
          count: 1,
        })
      }
      if (event.clickPosition) {
        const xPct = Math.round(event.clickPosition.xPct / 5) * 5
        const yPct = Math.round(event.clickPosition.yPct / 5) * 5
        const heatKey = `${event.path ?? "?"}\u0000${xPct}\u0000${yPct}`
        const cell = heatmap.get(heatKey) ?? { path: event.path ?? "?", xPct, yPct, count: 0 }
        cell.count++
        heatmap.set(heatKey, cell)
      }
    } else if (kind === "page_leave" && event.path && typeof event.durationMs === "number") {
      const stat = pageViewsByPath.get(event.path)
      if (stat) stat.durations.push(event.durationMs)
    } else if (kind === "conversion") {
      conversions.set(event.name, (conversions.get(event.name) ?? 0) + 1)
      const converter = event.userId || event.visitorId || sessionKey
      conversionVisitors.add(converter)
      const stat = conversionStats.get(event.name) ?? { count: 0, visitors: new Set<string>(), revenueMinor: 0 }
      stat.count++
      stat.visitors.add(converter)
      if (typeof event.revenueMinor === "number" && event.revenueMinor > 0) {
        stat.revenueMinor += event.revenueMinor
        if (event.currency) stat.currency = event.currency
        const currency = event.currency || "UNKNOWN"
        const bucket = revenueByCurrency.get(currency) ?? { totalMinor: 0, conversions: 0 }
        bucket.totalMinor += event.revenueMinor
        bucket.conversions++
        revenueByCurrency.set(currency, bucket)
      }
      conversionStats.set(event.name, stat)
    } else if (kind === "custom") {
      customEvents.set(event.name, (customEvents.get(event.name) ?? 0) + 1)
    }

    if (typeof event.scrollDepth === "number") {
      scrollSamples.push(event.scrollDepth)
      if (event.path) {
        const list = scrollByPage.get(event.path) ?? []
        list.push(event.scrollDepth)
        scrollByPage.set(event.path, list)
      }
    }

    if (event.form) {
      const id = event.form.id || event.form.step || "unnamed"
      const form = forms.get(id) ?? { started: 0, submitted: 0, abandoned: 0, errors: 0 }
      if (event.form.status === "start") form.started++
      else if (event.form.status === "submit") form.submitted++
      else if (event.form.status === "abandon") form.abandoned++
      else if (event.form.status === "error") form.errors++
      forms.set(id, form)
    }

    const targetLabel = event.element?.label ?? event.element?.role ?? "unlabelled"
    const targetPath = event.path ?? "?"
    if (event.rageClick || event.name === "rage_click") {
      rageClicks++
      const key = `${targetPath}\u0000${targetLabel}`
      const target = rageTargets.get(key) ?? { label: targetLabel, path: targetPath, count: 0 }
      target.count++
      rageTargets.set(key, target)
    }
    if (event.deadClick || event.name === "dead_click") {
      deadClicks++
      const key = `${targetPath}\u0000${targetLabel}`
      const target = deadTargets.get(key) ?? { label: targetLabel, path: targetPath, count: 0 }
      target.count++
      deadTargets.set(key, target)
    }

    daily.set(dayKey(event.timestamp), day)
  }

  // ── Per-session shape: entry, exit, depth, duration ───────────────────────
  const entryPages = new Map<string, number>()
  const exitPages = new Map<string, number>()
  const journeys = new Map<string, { steps: string[]; sessions: number }>()
  const sessionDurations: number[] = []
  const sessionPageCounts: number[] = []
  let bounced = 0

  for (const [, sessionEvents] of sessions) {
    const views = sessionEvents.filter((event) => kindOf(event) === "page_view" && event.path)
    if (views.length === 0) continue
    const paths = views.map((event) => event.path as string)
    const entry = paths[0]
    const exit = paths[paths.length - 1]
    entryPages.set(entry, (entryPages.get(entry) ?? 0) + 1)
    exitPages.set(exit, (exitPages.get(exit) ?? 0) + 1)
    const exitStat = pageViewsByPath.get(exit)
    if (exitStat) exitStat.exits++
    if (views.length === 1) bounced++
    sessionPageCounts.push(views.length)

    const spent = sessionEvents.reduce(
      (total, event) => total + (kindOf(event) === "page_leave" && typeof event.durationMs === "number" ? event.durationMs : 0),
      0,
    )
    if (spent > 0) sessionDurations.push(spent)

    const steps = [...new Set(paths)].slice(0, 3)
    const key = steps.join(" → ")
    const journey = journeys.get(key) ?? { steps, sessions: 0 }
    journey.sessions++
    journeys.set(key, journey)
  }

  const sessionCount = sessions.size
  const topPages: ProductPageStat[] = [...pageViewsByPath.entries()]
    .map(([path, stat]) => ({
      path,
      views: stat.views,
      visitors: stat.visitors.size,
      exits: stat.exits,
      ...(median(stat.durations) !== undefined ? { medianMs: median(stat.durations) } : {}),
    }))
    .sort((a, b) => b.views - a.views || a.path.localeCompare(b.path))
    .slice(0, MAX_TOP_PAGES)

  const topClicks = [...clicks.values()].sort((a, b) => b.count - a.count).slice(0, MAX_TOP_CLICKS)
  const topJourneys = [...journeys.values()].sort((a, b) => b.sessions - a.sessions).slice(0, MAX_JOURNEYS)

  const sessionsByVisitor = new Map<string, number>()
  for (const [, list] of sessions) {
    const visitor = list.find((event) => event.visitorId)?.visitorId
    if (!visitor) continue
    sessionsByVisitor.set(visitor, (sessionsByVisitor.get(visitor) ?? 0) + 1)
  }
  const returning = [...sessionsByVisitor.values()].filter((count) => count > 1).length

  const intentScores = [...visitorEvents.values()].map((list) => intentScoreFor(list))
  const intentCounts = { high: 0, medium: 0, low: 0 }
  for (const score of intentScores) intentCounts[intentBand(score)]++

  const revenueCurrencies = [...revenueByCurrency.entries()]
    .map(([currency, value]) => ({ currency, ...value }))
    .sort((a, b) => b.totalMinor - a.totalMinor)
  const singleCurrency = revenueCurrencies.length === 1 ? revenueCurrencies[0] : undefined
  const paidConversions = revenueCurrencies.reduce((total, row) => total + row.conversions, 0)

  const formStats: ProductFormStat[] = [...forms.entries()]
    .map(([id, form]) => {
      const started = Math.max(form.started, form.submitted + form.abandoned + form.errors)
      return {
        id,
        started,
        submitted: form.submitted,
        abandoned: form.abandoned,
        errors: form.errors,
        completionRate: started > 0 ? Math.round((form.submitted / started) * 100) / 100 : 0,
      }
    })
    .sort((a, b) => b.started - a.started)
    .slice(0, MAX_TOP_PAGES)

  const summary: ProductSummary = {
    windowDays,
    since,
    sampled: options.sampled ?? false,
    totalEvents,
    ...(usable.length > 0 ? { lastEventAt: usable[usable.length - 1].timestamp } : {}),
    pageViews,
    sessions: sessionCount,
    visitors: visitors.size,
    returningVisitors: returning,
    newVisitors: Math.max(0, visitors.size - returning),
    pagesPerSession: sessionCount > 0 ? Math.round((pageViews / sessionCount) * 10) / 10 : 0,
    medianPagesPerSession: median(sessionPageCounts) ?? 0,
    bounceRate: sessionCount > 0 ? Math.round((bounced / sessionCount) * 100) / 100 : 0,
    ...(median(sessionDurations) !== undefined ? { medianSessionMs: median(sessionDurations) } : {}),
    topPages,
    entryPages: [...entryPages.entries()]
      .map(([path, count]) => ({ path, sessions: count }))
      .sort((a, b) => b.sessions - a.sessions)
      .slice(0, MAX_TOP_PAGES),
    exitPages: [...exitPages.entries()]
      .map(([path, count]) => ({ path, sessions: count }))
      .sort((a, b) => b.sessions - a.sessions)
      .slice(0, MAX_TOP_PAGES),
    topClicks,
    daily: [...daily.entries()]
      .map(([date, day]) => ({
        date,
        pageViews: day.pageViews,
        events: day.events,
        sessions: day.sessions.size,
        visitors: day.visitors.size,
      }))
      .sort((a, b) => a.date.localeCompare(b.date)),
    devices: [...devices.entries()]
      .map(([device, set]) => ({ device, sessions: set.size }))
      .sort((a, b) => b.sessions - a.sessions),
    referrers: [...referrers.entries()]
      .map(([host, set]) => ({ host, sessions: set.size }))
      .sort((a, b) => b.sessions - a.sessions)
      .slice(0, MAX_TOP_PAGES),
    directSessions: channels.get("direct")?.sessions.size ?? 0,
    journeys: topJourneys,
    eventCounts: [...eventCounts.entries()]
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
      .slice(0, MAX_TOP_PAGES),
    customEvents: [...customEvents.entries()]
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, MAX_TOP_PAGES),
    conversions: [...conversions.entries()]
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, MAX_TOP_PAGES),
    signals: [],
    channels: [...channels.entries()]
      .map(([channel, set]) => ({ channel, sessions: set.sessions.size, visitors: set.visitors.size }))
      .sort((a, b) => b.sessions - a.sessions),
    firstTouchChannels: [...firstTouchChannels.entries()]
      .map(([channel, set]) => ({ channel, sessions: set.sessions.size, visitors: set.visitors.size }))
      .sort((a, b) => b.sessions - a.sessions),
    campaigns: [...campaigns.values()]
      .map((campaign) => ({
        ...(campaign.source ? { source: campaign.source } : {}),
        ...(campaign.medium ? { medium: campaign.medium } : {}),
        ...(campaign.campaign ? { campaign: campaign.campaign } : {}),
        channel: campaign.channel,
        sessions: campaign.sessions.size,
        visitors: campaign.visitors.size,
      }))
      .sort((a, b) => b.sessions - a.sessions)
      .slice(0, MAX_CAMPAIGNS),
    referrerUrls: [...referrerUrls.values()]
      .map((referrer) => ({
        host: referrer.host,
        url: referrer.url,
        sessions: referrer.sessions.size,
        visitors: referrer.visitors.size,
      }))
      .sort((a, b) => b.sessions - a.sessions)
      .slice(0, MAX_TOP_PAGES),
    geo: {
      countries: [...countries.entries()]
        .map(([name, set]) => ({ name, sessions: set.sessions.size, visitors: set.visitors.size }))
        .sort((a, b) => b.sessions - a.sessions)
        .slice(0, MAX_GEO_ROWS),
      regions: [...regions.entries()]
        .map(([name, set]) => ({ name, sessions: set.sessions.size, visitors: set.visitors.size }))
        .sort((a, b) => b.sessions - a.sessions)
        .slice(0, MAX_GEO_ROWS),
      cities: [...cities.entries()]
        .map(([name, set]) => ({ name, sessions: set.sessions.size, visitors: set.visitors.size }))
        .sort((a, b) => b.sessions - a.sessions)
        .slice(0, MAX_GEO_ROWS),
    },
    revenue: {
      ...(singleCurrency ? { totalMinor: singleCurrency.totalMinor, currency: singleCurrency.currency } : {}),
      ...(singleCurrency && paidConversions > 0
        ? { averageOrderValueMinor: Math.round(singleCurrency.totalMinor / paidConversions) }
        : {}),
      byCurrency: revenueCurrencies,
    },
    conversionStats: [...conversionStats.entries()]
      .map(([name, stat]) => ({
        name,
        count: stat.count,
        visitors: stat.visitors.size,
        revenueMinor: stat.revenueMinor,
        ...(stat.currency ? { currency: stat.currency } : {}),
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, MAX_TOP_PAGES),
    uniqueConverters: conversionVisitors.size,
    conversionRate: visitors.size > 0 ? Math.round((conversionVisitors.size / visitors.size) * 1000) / 1000 : 0,
    scroll: {
      samples: scrollSamples.length,
      ...(scrollSamples.length > 0
        ? {
            averageDepth: Math.round(scrollSamples.reduce((total, value) => total + value, 0) / scrollSamples.length),
            p50Depth: percentile(scrollSamples, 50),
            p90Depth: percentile(scrollSamples, 90),
          }
        : {}),
      byPage: [...scrollByPage.entries()]
        .map(([path, values]) => ({
          path,
          samples: values.length,
          averageDepth: Math.round(values.reduce((total, value) => total + value, 0) / values.length),
        }))
        .sort((a, b) => b.samples - a.samples)
        .slice(0, MAX_TOP_PAGES),
    },
    forms: formStats,
    engagement: {
      rageClicks,
      deadClicks,
      topRageTargets: [...rageTargets.values()].sort((a, b) => b.count - a.count).slice(0, MAX_TOP_PAGES),
      topDeadTargets: [...deadTargets.values()].sort((a, b) => b.count - a.count).slice(0, MAX_TOP_PAGES),
    },
    heatmap: [...heatmap.values()].sort((a, b) => b.count - a.count).slice(0, MAX_HEATMAP_CELLS),
    intent: {
      averageScore: intentScores.length > 0 ? Math.round(intentScores.reduce((total, value) => total + value, 0) / intentScores.length) : 0,
      ...intentCounts,
    },
  }

  summary.signals = productSignals(summary)
  return summary
}

/**
 * What the numbers mean, in the founder's words.
 *
 * Each signal is a complete sentence with the number that justifies it, so it
 * can be read on its own — in the panel, in a digest, or in an email — without
 * the chart next to it. Nothing is said below the sample size where it would be
 * noise, and nothing is said at all when there is nothing measured.
 */
export function productSignals(summary: ProductSummary): string[] {
  if (summary.sessions === 0) return []

  const signals: string[] = []

  // Where they stop: the page that ends the most visits, relative to the
  // visits that reached it. This is the single most actionable number here.
  const worstExit = [...summary.topPages]
    .filter((page) => page.views >= MIN_SESSIONS_FOR_SIGNAL && page.exits > 0)
    .map((page) => ({ page, rate: page.exits / page.views }))
    .sort((a, b) => b.rate - a.rate)[0]

  if (worstExit && worstExit.rate >= 0.4 && summary.sessions >= MIN_SESSIONS_FOR_SIGNAL) {
    signals.push(
      `${worstExit.page.path} is where people stop: ${percent(worstExit.page.exits, worstExit.page.views)}% of the visits that reached it ended there. That is the page to fix first.`,
    )
  }

  const busiest = summary.topPages[0]
  if (busiest && summary.pageViews > 0) {
    const share = percent(busiest.views, summary.pageViews)
    if (share >= 30) {
      signals.push(`${busiest.path} is your front door — ${share}% of all page views land there.`)
    }
  }

  if (summary.sessions >= MIN_SESSIONS_FOR_SIGNAL) {
    if (summary.bounceRate >= 0.6) {
      signals.push(
        `${Math.round(summary.bounceRate * 100)}% of visits end after a single page. A clearer next step on the first page is the cheapest fix.`,
      )
    } else if (summary.pagesPerSession >= 2.5) {
      signals.push(`Visitors look at ${summary.pagesPerSession} pages per visit on average — people are exploring, not bouncing.`)
    }
  }

  const topClick = summary.topClicks[0]
  if (topClick && topClick.count >= MIN_SESSIONS_FOR_SIGNAL) {
    signals.push(`The most pressed thing is “${topClick.label}” on ${topClick.path} (${topClick.count} presses).`)
  }

  const journey = summary.journeys[0]
  if (journey && journey.steps.length >= 2 && journey.sessions >= MIN_SESSIONS_FOR_SIGNAL) {
    signals.push(`The usual path is ${journey.steps.join(" → ")} — ${journey.sessions} visits took it.`)
  }

  if (summary.referrers[0] && summary.referrers[0].sessions >= MIN_SESSIONS_FOR_SIGNAL) {
    signals.push(`Most visits arrive from ${summary.referrers[0].host}.`)
  }

  if (summary.revenue.byCurrency.length > 0) {
    const row = summary.revenue.byCurrency[0]
    signals.push(
      `Recorded revenue: ${(row.totalMinor / 100).toFixed(2)} ${row.currency} from ${row.conversions} paid conversion${row.conversions === 1 ? "" : "s"}.`,
    )
  }

  if (summary.uniqueConverters > 0 && summary.visitors > 0) {
    signals.push(`${Math.round(summary.conversionRate * 100)}% of visitors converted at least once.`)
  }

  const channel = summary.channels[0]
  if (channel && channel.sessions >= MIN_SESSIONS_FOR_SIGNAL) {
    signals.push(`${channel.channel} brings the most visits (${channel.sessions}).`)
  }

  return signals.slice(0, 5)
}

/** The summary of a project with nothing measured — what a failed read falls back to. */
export function emptyProductSummary(windowDays: number): ProductSummary {
  const days = Math.max(1, Math.min(MAX_DAILY_DAYS, Math.floor(windowDays)))
  return summariseProduct([], { windowDays: days, since: Date.now() - days * 24 * 60 * 60 * 1000 })
}
