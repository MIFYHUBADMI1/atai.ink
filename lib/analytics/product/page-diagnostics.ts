/**
 * Page-level analytics for the SEO & conversion report.
 *
 * `summariseProduct` answers "what did the site do"; this answers "what did
 * this page do, and did a visit that touched it end in a conversion". It is
 * pure, so the numbers in the report can be reproduced in a test without a
 * database or a browser.
 */

import type { ProductEvent } from "./summary"

export interface ProductPageDiagnostic {
  path: string
  views: number
  sessions: number
  visitors: number
  /** Sessions whose last page in the window was this page. */
  exits: number
  /** Exits divided by sessions that touched this page (0–1). */
  exitRate: number
  medianMs?: number
  /** Clicks recorded on this page. */
  clicks: number
  deadClicks: number
  rageClicks: number
  /** Average scroll depth (0–100) when the collector reported one. */
  scrollDepth?: number
  /** Conversion events whose session also touched this page. */
  conversions: number
  /** Unique visitors who converted in a session that touched this page. */
  converters: number
  /** Converters divided by visitors who touched this page (0–1). */
  conversionRate: number
  /** Only present when every paid conversion on this page used one currency. */
  revenueMinor?: number
  currency?: string
}

const MAX_PAGES = 12

function kindOf(event: ProductEvent): string {
  return event.kind ?? (event.name === "page_view" ? "page_view" : event.name === "click" ? "click" : "custom")
}

function sessionKey(event: ProductEvent): string {
  return event.sessionId || event.visitorId || "anonymous"
}

function visitorKey(event: ProductEvent): string {
  return event.visitorId || event.userId || event.sessionId || "anonymous"
}

function median(values: number[]): number | undefined {
  if (values.length === 0) return undefined
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 0 ? Math.round((sorted[mid - 1] + sorted[mid]) / 2) : sorted[mid]
}

interface Bucket {
  path: string
  views: number
  exits: number
  sessions: Set<string>
  visitors: Set<string>
  clicks: number
  deadClicks: number
  rageClicks: number
  scroll: number[]
  durations: number[]
  conversions: number
  converterKeys: Set<string>
  revenueByCurrency: Map<string, number>
}

function bucketFor(buckets: Map<string, Bucket>, path: string): Bucket {
  const existing = buckets.get(path)
  if (existing) return existing
  const bucket: Bucket = {
    path,
    views: 0,
    exits: 0,
    sessions: new Set(),
    visitors: new Set(),
    clicks: 0,
    deadClicks: 0,
    rageClicks: 0,
    scroll: [],
    durations: [],
    conversions: 0,
    converterKeys: new Set(),
    revenueByCurrency: new Map(),
  }
  buckets.set(path, bucket)
  return bucket
}

export function buildPageDiagnostics(events: ProductEvent[]): ProductPageDiagnostic[] {
  const buckets = new Map<string, Bucket>()
  const lastPathBySession = new Map<string, { path: string; timestamp: number }>()
  const sessionPaths = new Map<string, Set<string>>()
  const conversionsBySession = new Map<
    string,
    { count: number; visitors: Set<string>; revenueByCurrency: Map<string, number> }
  >()

  for (const event of events) {
    const path = event.path
    if (!path) continue
    const bucket = bucketFor(buckets, path)
    const kind = kindOf(event)

    if (kind === "page_view") bucket.views++
    bucket.sessions.add(sessionKey(event))
    bucket.visitors.add(visitorKey(event))
    if (kind === "click") bucket.clicks++
    if (event.deadClick) bucket.deadClicks++
    if (event.rageClick) bucket.rageClicks++
    if (typeof event.scrollDepth === "number") bucket.scroll.push(event.scrollDepth)
    if (typeof event.durationMs === "number" && event.durationMs >= 0) bucket.durations.push(event.durationMs)

    const session = sessionKey(event)
    const paths = sessionPaths.get(session) ?? new Set<string>()
    paths.add(path)
    sessionPaths.set(session, paths)

    if (kind === "conversion") {
      const conversion = conversionsBySession.get(session) ?? {
        count: 0,
        visitors: new Set<string>(),
        revenueByCurrency: new Map<string, number>(),
      }
      conversion.count++
      conversion.visitors.add(visitorKey(event))
      if (typeof event.revenueMinor === "number" && event.revenueMinor > 0) {
        const currency = event.currency || "UNKNOWN"
        conversion.revenueByCurrency.set(currency, (conversion.revenueByCurrency.get(currency) ?? 0) + event.revenueMinor)
      }
      conversionsBySession.set(session, conversion)
    }

    const last = lastPathBySession.get(session)
    if (!last || event.timestamp >= last.timestamp) {
      lastPathBySession.set(session, { path, timestamp: event.timestamp })
    }
  }

  for (const last of lastPathBySession.values()) {
    const bucket = buckets.get(last.path)
    if (bucket) bucket.exits++
  }

  // A page is credited with the conversions that happened in a session which
  // touched it. That is what makes a high-traffic landing page visible even
  // when the conversion event itself is recorded on /thank-you.
  for (const [session, conversion] of conversionsBySession) {
    for (const path of sessionPaths.get(session) ?? []) {
      const bucket = buckets.get(path)
      if (!bucket) continue
      bucket.conversions += conversion.count
      for (const visitor of conversion.visitors) bucket.converterKeys.add(visitor)
      for (const [currency, amount] of conversion.revenueByCurrency) {
        bucket.revenueByCurrency.set(currency, (bucket.revenueByCurrency.get(currency) ?? 0) + amount)
      }
    }
  }

  return [...buckets.values()]
    .map((bucket) => {
      const sessions = bucket.sessions.size
      const visitors = bucket.visitors.size
      const duration = median(bucket.durations)
      const singleCurrency =
        bucket.revenueByCurrency.size === 1 ? [...bucket.revenueByCurrency.entries()][0] : null
      return {
        path: bucket.path,
        views: bucket.views,
        sessions,
        visitors,
        exits: bucket.exits,
        exitRate: sessions > 0 ? Math.round((bucket.exits / sessions) * 1000) / 1000 : 0,
        ...(duration !== undefined ? { medianMs: duration } : {}),
        clicks: bucket.clicks,
        deadClicks: bucket.deadClicks,
        rageClicks: bucket.rageClicks,
        ...(bucket.scroll.length > 0
          ? { scrollDepth: Math.round(bucket.scroll.reduce((total, value) => total + value, 0) / bucket.scroll.length) }
          : {}),
        conversions: bucket.conversions,
        converters: bucket.converterKeys.size,
        conversionRate: visitors > 0 ? Math.round((bucket.converterKeys.size / visitors) * 1000) / 1000 : 0,
        ...(singleCurrency ? { revenueMinor: singleCurrency[1], currency: singleCurrency[0] } : {}),
      }
    })
    .sort((a, b) => b.views - a.views || b.sessions - a.sessions || a.path.localeCompare(b.path))
    .slice(0, MAX_PAGES)
}
