import "server-only"

import { analyticsEventsCol } from "@/lib/db/collections"
import type { AnalyticsEventDoc } from "@/lib/types/db"
import { getProductAnalytics } from "@/lib/analytics/product/service"
import type { AnalyticsSummaryResultData } from "./mapper"

/**
 * Atai Runtime — first-party analytics store (server-only).
 *
 * Persists tracked events and reads the same product summary the Growth page
 * renders. Both surfaces share one read model, so the SDK can never report a
 * different number from the dashboard for the same window.
 *
 * @module lib/runtime/router/adapters/analytics/store
 */

/** Persist a normalized batch of events; returns how many were inserted. */
export async function recordEvents(events: AnalyticsEventDoc[]): Promise<number> {
  if (events.length === 0) return 0
  const col = await analyticsEventsCol()

  // Best-effort idempotency: a retry that carries the same eventId must not
  // double-count a conversion. A concurrent retry can still race; the unique
  // index is the follow-up, but this covers the common sequential retry.
  const withIds = events.filter((event) => event.eventId)
  if (withIds.length > 0) {
    const projectId = events[0]?.projectId
    const ids = [...new Set(withIds.map((event) => event.eventId as string))]
    const existing = await col
      .find({ projectId, eventId: { $in: ids } }, { projection: { eventId: 1 } })
      .toArray()
    const seen = new Set(existing.map((row) => row.eventId))
    events = events.filter((event) => !event.eventId || !seen.has(event.eventId))
    if (events.length === 0) return 0
  }

  const result = await col.insertMany(events, { ordered: false })
  return result.insertedCount
}

/**
 * Compute the full product summary for one project over a look-back window:
 * pages, journeys, clicks, devices, referrers, time on page, custom events and
 * conversions. The read is capped and says `sampled: true` when it hits the
 * cap, so a floor is never presented as an exact number.
 */
export async function computeSummary(
  projectId: string,
  windowDays: number,
  now: number = Date.now(),
): Promise<AnalyticsSummaryResultData> {
  const summary = await getProductAnalytics(projectId, windowDays, now)
  return {
    windowDays: summary.windowDays,
    since: summary.since,
    sampled: summary.sampled,
    totalEvents: summary.totalEvents,
    pageViews: summary.pageViews,
    sessions: summary.sessions,
    uniqueVisitors: summary.visitors,
    returningVisitors: summary.returningVisitors,
    newVisitors: summary.newVisitors,
    pagesPerSession: summary.pagesPerSession,
    bounceRate: summary.bounceRate,
    ...(summary.medianSessionMs !== undefined ? { medianSessionMs: summary.medianSessionMs } : {}),
    topEvents: summary.eventCounts,
    topPages: summary.topPages,
    entryPages: summary.entryPages,
    exitPages: summary.exitPages,
    topClicks: summary.topClicks,
    daily: summary.daily,
    devices: summary.devices,
    referrers: summary.referrers,
    directSessions: summary.directSessions,
    journeys: summary.journeys,
    eventCounts: summary.eventCounts,
    customEvents: summary.customEvents,
    conversions: summary.conversions,
    signals: summary.signals,
    channels: summary.channels,
    firstTouchChannels: summary.firstTouchChannels,
    campaigns: summary.campaigns,
    referrerUrls: summary.referrerUrls,
    geo: summary.geo,
    revenue: summary.revenue,
    conversionStats: summary.conversionStats,
    uniqueConverters: summary.uniqueConverters,
    conversionRate: summary.conversionRate,
    scroll: summary.scroll,
    forms: summary.forms,
    engagement: summary.engagement,
    heatmap: summary.heatmap,
    intent: summary.intent,
  }
}
