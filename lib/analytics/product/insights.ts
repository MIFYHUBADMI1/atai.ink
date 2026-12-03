/**
 * Product analytics — query, funnel, retention and timeline read models.
 *
 * These are pure so the API, the SDK and the tests share one definition of a
 * conversion step, a cohort or a session. The service layer only decides which
 * events to read; this module decides what they mean.
 */

import type { ProductEvent, ProductSummary } from "./summary"
import { intentScoreFor } from "./summary"

export type ProductFunnelStepType = "page" | "event"

export interface ProductFunnelStep {
  type: ProductFunnelStepType
  value: string
}

export interface ProductFunnelStepResult {
  index: number
  label: string
  /** Groups (sessions or visitors) that reached this step. */
  reached: number
  /** Share of the first step's groups that reached this step (0–1). */
  conversionRate: number
  /** Groups lost since the previous step. */
  dropped: number
  /** Share lost since the previous step (0–1). */
  dropOffRate: number
}

export interface ProductFunnel {
  steps: ProductFunnelStepResult[]
  /** Last step reached divided by first step reached (0–1). */
  overallConversionRate: number
  scope: "session" | "visitor"
  /** True when the read hit its event cap. */
  sampled: boolean
}

export interface ProductRetentionCohort {
  cohort: string
  users: number
  /** Retained users at period 0, 1, 2 … (period 0 is the cohort itself). */
  retained: number[]
}

export interface ProductRetention {
  unit: "day" | "week"
  periods: number
  cohorts: ProductRetentionCohort[]
  sampled: boolean
}

export interface ProductTimelineEvent {
  name: string
  kind: string
  path?: string
  timestamp: number
  channel?: string
  revenueMinor?: number
  currency?: string
  scrollDepth?: number
  form?: ProductEvent["form"]
  element?: ProductEvent["element"]
  properties?: ProductEvent["properties"]
}

export interface ProductTimelineSession {
  sessionId: string
  visitorId?: string
  userId?: string
  startedAt: number
  endedAt: number
  channel?: string
  events: ProductTimelineEvent[]
  intentScore: number
}

export interface ProductQueryFilter {
  from?: number
  to?: number
  path?: string
  event?: string
  device?: string
  channel?: string
  country?: string
  referrerHost?: string
  userId?: string
  visitorId?: string
  sessionId?: string
}

export interface ProductComparisonMetric {
  current: number
  previous: number
  /** Percent change, or null when the previous value was zero. */
  changePct: number | null
}

export interface ProductComparison {
  currentWindowDays: number
  previousWindowDays: number
  sessions: ProductComparisonMetric
  visitors: ProductComparisonMetric
  pageViews: ProductComparisonMetric
  conversions: ProductComparisonMetric
  conversionRate: ProductComparisonMetric
  revenueMinor: ProductComparisonMetric
  /** Added with the promotion baseline; optional so older payloads still read. */
  medianSessionMs?: ProductComparisonMetric
  bounceRate?: ProductComparisonMetric
  medianPagesPerSession?: ProductComparisonMetric
  /** False when the two windows do not share exactly one currency. */
  revenueComparable: boolean
  /** Present only when `revenueComparable` is true. */
  revenueCurrency?: string
}

function matchesFilter(event: ProductEvent, filter: ProductQueryFilter): boolean {
  if (filter.from !== undefined && event.timestamp < filter.from) return false
  if (filter.to !== undefined && event.timestamp > filter.to) return false
  if (filter.path && event.path !== filter.path) return false
  if (filter.event && event.name !== filter.event) return false
  if (filter.device && event.device !== filter.device) return false
  if (filter.channel && event.channel !== filter.channel) return false
  if (filter.country && event.geo?.country !== filter.country) return false
  if (filter.referrerHost && event.referrerHost !== filter.referrerHost) return false
  if (filter.userId && event.userId !== filter.userId) return false
  if (filter.visitorId && event.visitorId !== filter.visitorId) return false
  if (filter.sessionId && event.sessionId !== filter.sessionId) return false
  return true
}

export function filterProductEvents(events: ProductEvent[], filter: ProductQueryFilter = {}): ProductEvent[] {
  return events.filter((event) => matchesFilter(event, filter))
}

function groupKey(event: ProductEvent, scope: "session" | "visitor"): string {
  return scope === "visitor" ? event.visitorId || event.userId || event.sessionId || "anonymous" : event.sessionId || event.visitorId || "anonymous"
}

function stepMatches(event: ProductEvent, step: ProductFunnelStep): boolean {
  return step.type === "page" ? event.path === step.value : event.name === step.value
}

export function buildFunnel(
  events: ProductEvent[],
  steps: ProductFunnelStep[],
  options: { scope?: "session" | "visitor"; sampled?: boolean } = {},
): ProductFunnel {
  const scope = options.scope ?? "session"
  if (steps.length === 0) {
    return { steps: [], overallConversionRate: 0, scope, sampled: options.sampled ?? false }
  }

  const groups = new Map<string, ProductEvent[]>()
  for (const event of events) {
    const key = groupKey(event, scope)
    const list = groups.get(key) ?? []
    list.push(event)
    groups.set(key, list)
  }

  const reached = steps.map(() => 0)
  for (const [, list] of groups) {
    const ordered = [...list].sort((a, b) => a.timestamp - b.timestamp)
    let cursor = 0
    for (let stepIndex = 0; stepIndex < steps.length; stepIndex++) {
      const step = steps[stepIndex]
      const found = ordered.findIndex((event, index) => index >= cursor && stepMatches(event, step))
      if (found === -1) break
      reached[stepIndex]++
      cursor = found + 1
    }
  }

  const first = reached[0] ?? 0
  const results: ProductFunnelStepResult[] = steps.map((step, index) => {
    const previous = index === 0 ? first : reached[index - 1]
    return {
      index,
      label: step.type === "page" ? step.value : step.value,
      reached: reached[index],
      conversionRate: first > 0 ? Math.round((reached[index] / first) * 1000) / 1000 : 0,
      dropped: index === 0 ? 0 : Math.max(0, previous - reached[index]),
      dropOffRate: index === 0 || previous === 0 ? 0 : Math.round(((previous - reached[index]) / previous) * 1000) / 1000,
    }
  })

  return {
    steps: results,
    overallConversionRate: first > 0 ? Math.round((reached[reached.length - 1] / first) * 1000) / 1000 : 0,
    scope,
    sampled: options.sampled ?? false,
  }
}

function cohortKey(timestamp: number, unit: "day" | "week"): string {
  const date = new Date(timestamp)
  if (unit === "week") {
    const day = date.getUTCDay()
    const monday = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() - ((day + 6) % 7)))
    return monday.toISOString().slice(0, 10)
  }
  return date.toISOString().slice(0, 10)
}

export function buildRetention(
  events: ProductEvent[],
  options: { unit?: "day" | "week"; periods?: number; sampled?: boolean } = {},
): ProductRetention {
  const unit = options.unit ?? "week"
  const periods = Math.max(1, Math.min(12, Math.floor(options.periods ?? 6)))
  const periodMs = unit === "week" ? 7 * 24 * 60 * 60 * 1000 : 24 * 60 * 60 * 1000

  const byVisitor = new Map<string, ProductEvent[]>()
  for (const event of events) {
    const key = event.visitorId || event.userId || event.sessionId
    if (!key) continue
    const list = byVisitor.get(key) ?? []
    list.push(event)
    byVisitor.set(key, list)
  }

  const cohorts = new Map<string, { users: Map<string, Set<number>>; firstAt: number }>()
  for (const [visitor, list] of byVisitor) {
    const ordered = [...list].sort((a, b) => a.timestamp - b.timestamp)
    const firstAt = ordered[0].timestamp
    const cohort = cohortKey(firstAt, unit)
    const row = cohorts.get(cohort) ?? { users: new Map<string, Set<number>>(), firstAt }
    const active = row.users.get(visitor) ?? new Set<number>()
    for (const event of ordered) {
      const index = Math.floor((event.timestamp - firstAt) / periodMs)
      if (index >= 0 && index < periods) active.add(index)
    }
    row.users.set(visitor, active)
    cohorts.set(cohort, row)
  }

  return {
    unit,
    periods,
    cohorts: [...cohorts.entries()]
      .map(([cohort, row]) => {
        const retained = Array.from({ length: periods }, (_, index) =>
          [...row.users.values()].filter((active) => active.has(index)).length,
        )
        return { cohort, users: row.users.size, retained }
      })
      .sort((a, b) => a.cohort.localeCompare(b.cohort)),
    sampled: options.sampled ?? false,
  }
}

export function buildTimeline(
  events: ProductEvent[],
  options: { limit?: number } = {},
): ProductTimelineSession[] {
  const limit = Math.max(1, Math.min(100, Math.floor(options.limit ?? 25)))
  const sessions = new Map<string, ProductEvent[]>()
  for (const event of events) {
    const key = event.sessionId || event.visitorId || "anonymous"
    const list = sessions.get(key) ?? []
    list.push(event)
    sessions.set(key, list)
  }

  return [...sessions.entries()]
    .map(([sessionId, list]) => {
      const ordered = [...list].sort((a, b) => a.timestamp - b.timestamp)
      const first = ordered[0]
      const last = ordered[ordered.length - 1]
      const visitorId = ordered.find((event) => event.visitorId)?.visitorId
      const userId = ordered.find((event) => event.userId)?.userId
      return {
        sessionId,
        ...(visitorId ? { visitorId } : {}),
        ...(userId ? { userId } : {}),
        startedAt: first.timestamp,
        endedAt: last.timestamp,
        ...(first.channel ? { channel: first.channel } : {}),
        events: ordered.slice(0, 200).map((event) => ({
          name: event.name,
          kind: event.kind ?? "custom",
          ...(event.path ? { path: event.path } : {}),
          timestamp: event.timestamp,
          ...(event.channel ? { channel: event.channel } : {}),
          ...(event.revenueMinor !== undefined ? { revenueMinor: event.revenueMinor } : {}),
          ...(event.currency ? { currency: event.currency } : {}),
          ...(event.scrollDepth !== undefined ? { scrollDepth: event.scrollDepth } : {}),
          ...(event.form ? { form: event.form } : {}),
          ...(event.element ? { element: event.element } : {}),
          ...(event.properties ? { properties: event.properties } : {}),
        })),
        intentScore: intentScoreFor(ordered),
      }
    })
    .sort((a, b) => b.startedAt - a.startedAt)
    .slice(0, limit)
}

function metric(current: number, previous: number): ProductComparisonMetric {
  return {
    current,
    previous,
    changePct: previous > 0 ? Math.round(((current - previous) / previous) * 1000) / 10 : null,
  }
}

export function compareSummaries(current: ProductSummary, previous: ProductSummary): ProductComparison {
  const currentRevenue = current.revenue.byCurrency.length === 1 ? current.revenue.byCurrency[0] : undefined
  const previousRevenue = previous.revenue.byCurrency.length === 1 ? previous.revenue.byCurrency[0] : undefined
  const revenueComparable = Boolean(
    currentRevenue && previousRevenue && currentRevenue.currency === previousRevenue.currency,
  )
  return {
    currentWindowDays: current.windowDays,
    previousWindowDays: previous.windowDays,
    sessions: metric(current.sessions, previous.sessions),
    visitors: metric(current.visitors, previous.visitors),
    pageViews: metric(current.pageViews, previous.pageViews),
    conversions: metric(current.uniqueConverters, previous.uniqueConverters),
    conversionRate: metric(current.conversionRate, previous.conversionRate),
    medianSessionMs: metric(current.medianSessionMs ?? 0, previous.medianSessionMs ?? 0),
    bounceRate: metric(current.bounceRate, previous.bounceRate),
    medianPagesPerSession: metric(current.medianPagesPerSession, previous.medianPagesPerSession),
    revenueMinor: metric(
      revenueComparable ? currentRevenue!.totalMinor : 0,
      revenueComparable ? previousRevenue!.totalMinor : 0,
    ),
    revenueComparable,
    ...(revenueComparable ? { revenueCurrency: currentRevenue!.currency } : {}),
  }
}

/**
 * Rebuild the current side of a promotion baseline from the latest summary.
 *
 * The baseline is fixed, but the 15s live poll refreshes the current summary
 * without asking for the comparison again. Rebuilding keeps the number on the
 * card and the delta beside it describing the same read, instead of showing a
 * live value with a delta from the previous poll.
 */
export function reconcileComparisonWithBaseline(
  summary: ProductSummary,
  baseline: ProductComparison,
): ProductComparison {
  const currentRevenue = summary.revenue.byCurrency.length === 1 ? summary.revenue.byCurrency[0] : undefined
  const revenueComparable = Boolean(
    baseline.revenueComparable &&
      baseline.revenueCurrency &&
      currentRevenue &&
      currentRevenue.currency === baseline.revenueCurrency,
  )
  return {
    currentWindowDays: summary.windowDays,
    previousWindowDays: baseline.previousWindowDays,
    sessions: metric(summary.sessions, baseline.sessions.previous),
    visitors: metric(summary.visitors, baseline.visitors.previous),
    pageViews: metric(summary.pageViews, baseline.pageViews.previous),
    conversions: metric(summary.uniqueConverters, baseline.conversions.previous),
    conversionRate: metric(summary.conversionRate, baseline.conversionRate.previous),
    ...(baseline.medianSessionMs
      ? { medianSessionMs: metric(summary.medianSessionMs ?? 0, baseline.medianSessionMs.previous) }
      : {}),
    ...(baseline.bounceRate ? { bounceRate: metric(summary.bounceRate, baseline.bounceRate.previous) } : {}),
    ...(baseline.medianPagesPerSession
      ? {
          medianPagesPerSession: metric(
            summary.medianPagesPerSession,
            baseline.medianPagesPerSession.previous,
          ),
        }
      : {}),
    revenueMinor: metric(
      revenueComparable ? currentRevenue!.totalMinor : 0,
      revenueComparable ? baseline.revenueMinor.previous : 0,
    ),
    revenueComparable,
    ...(revenueComparable ? { revenueCurrency: baseline.revenueCurrency! } : {}),
  }
}
