import "server-only"

import type { ProductQueryFilter } from "./insights"
import {
  getProductAnalytics,
  getProductComparison,
  getProductEventRows,
  getProductFunnel,
  getProductRetention,
  getProductTimeline,
} from "./service"

/**
 * HTTP-shaped analytics reads, shared by the project and business routes.
 *
 * Both surfaces must answer the same query the same way; duplicating the
 * parameter names or the CSV columns is how the two drift apart.
 */

const CSV_COLUMNS = [
  "timestamp",
  "name",
  "kind",
  "path",
  "visitorId",
  "userId",
  "sessionId",
  "channel",
  "referrerHost",
  "referrer",
  "firstTouchChannel",
  "firstTouchSource",
  "utmSource",
  "utmMedium",
  "utmCampaign",
  "country",
  "region",
  "city",
  "device",
  "durationMs",
  "scrollDepth",
  "revenueMinor",
  "currency",
  "rageClick",
  "deadClick",
  "formId",
  "formStatus",
  "clickXPct",
  "clickYPct",
  "elementRole",
  "elementLabel",
] as const

export function parseAnalyticsWindow(url: URL): number {
  return Math.max(1, Math.min(90, Number(url.searchParams.get("windowDays") ?? 30) || 30))
}

export function parseAnalyticsFilter(url: URL): ProductQueryFilter {
  const text = (key: string) => url.searchParams.get(key)?.trim() || undefined
  const number = (key: string) => {
    const raw = url.searchParams.get(key)
    if (!raw) return undefined
    const value = Number(raw)
    return Number.isFinite(value) ? value : undefined
  }
  return {
    ...(number("from") !== undefined ? { from: number("from") } : {}),
    ...(number("to") !== undefined ? { to: number("to") } : {}),
    ...(text("path") ? { path: text("path") } : {}),
    ...(text("event") ? { event: text("event") } : {}),
    ...(text("device") ? { device: text("device") } : {}),
    ...(text("channel") ? { channel: text("channel") } : {}),
    ...(text("country") ? { country: text("country") } : {}),
    ...(text("referrerHost") ? { referrerHost: text("referrerHost") } : {}),
    ...(text("userId") ? { userId: text("userId") } : {}),
    ...(text("visitorId") ? { visitorId: text("visitorId") } : {}),
    ...(text("sessionId") ? { sessionId: text("sessionId") } : {}),
  }
}

export function parseFunnelSteps(raw: string | null): Array<{ type: "page" | "event"; value: string }> | null {
  if (!raw) return null
  const steps = raw
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const [kind, ...rest] = part.split(":")
      const value = rest.join(":").trim()
      return kind === "page" || kind === "event" ? { type: kind, value } : null
    })
    .filter((step): step is { type: "page" | "event"; value: string } => Boolean(step?.value))
  return steps.length >= 2 ? steps : null
}

function csvCell(value: unknown): string {
  if (value === undefined || value === null) return ""
  let text = String(value)
  // Spreadsheet formula injection: a founder's own event name must not run in
  // the spreadsheet it is opened in.
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

export async function buildAnalyticsPayload(projectId: string, url: URL): Promise<Record<string, unknown>> {
  const windowDays = parseAnalyticsWindow(url)
  const filter = parseAnalyticsFilter(url)
  const payload: Record<string, unknown> = { summary: await getProductAnalytics(projectId, windowDays, Date.now(), filter) }

  if (url.searchParams.get("compare") === "1" || url.searchParams.get("compare") === "previous") {
    const comparison = await getProductComparison(projectId, windowDays, Date.now(), filter)
    payload.previous = comparison.previous
    payload.comparison = comparison.comparison
  }

  const steps = parseFunnelSteps(url.searchParams.get("funnel"))
  if (steps) {
    payload.funnel = await getProductFunnel(projectId, steps, {
      windowDays,
      filter,
      scope: url.searchParams.get("scope") === "visitor" ? "visitor" : "session",
    })
  }

  const retention = url.searchParams.get("retention")
  if (retention) {
    const [unitRaw, periodsRaw] = retention.split(":")
    payload.retention = await getProductRetention(projectId, {
      windowDays,
      filter,
      unit: unitRaw === "day" ? "day" : "week",
      periods: Math.max(1, Math.min(12, Number(periodsRaw ?? 6) || 6)),
    })
  }

  const timeline = url.searchParams.get("timeline")
  if (timeline) {
    payload.timeline = await getProductTimeline(projectId, {
      windowDays,
      filter,
      limit: Math.max(1, Math.min(100, Number(timeline) || 25)),
    })
  }

  return payload
}

export async function buildAnalyticsCsv(projectId: string, url: URL): Promise<string> {
  const limit = Math.max(1, Math.min(5_000, Number(url.searchParams.get("limit") ?? 5_000) || 5_000))
  const read = await getProductEventRows(projectId, {
    windowDays: parseAnalyticsWindow(url),
    limit,
    filter: parseAnalyticsFilter(url),
  })
  const lines = [CSV_COLUMNS.join(",")]
  for (const event of read.events) {
    lines.push(
      [
        new Date(event.timestamp).toISOString(),
        event.name,
        event.kind ?? "custom",
        event.path,
        event.visitorId,
        event.userId,
        event.sessionId,
        event.channel,
        event.referrerHost,
        event.referrer,
        event.firstTouch?.channel,
        event.firstTouch?.utm?.source,
        event.utm?.source,
        event.utm?.medium,
        event.utm?.campaign,
        event.geo?.country,
        event.geo?.region,
        event.geo?.city,
        event.device,
        event.durationMs,
        event.scrollDepth,
        event.revenueMinor,
        event.currency,
        event.rageClick ? "true" : "",
        event.deadClick ? "true" : "",
        event.form?.id,
        event.form?.status,
        event.clickPosition?.xPct,
        event.clickPosition?.yPct,
        event.element?.role,
        event.element?.label,
      ]
        .map(csvCell)
        .join(","),
    )
  }
  return lines.join("\n")
}

export function analyticsCsvResponse(csv: string, projectId: string): Response {
  return new Response(csv, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="atai-analytics-${projectId}.csv"`,
      "cache-control": "no-store",
    },
  })
}
