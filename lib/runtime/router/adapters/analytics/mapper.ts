import "server-only"
import { z } from "zod"
import type { ProviderExecutionResponse } from "@/runtime/contracts/router"
import type { AnalyticsEventDoc } from "@/lib/types/db"
import type {
  ProductAttributionStat,
  ProductCampaignStat,
  ProductClickStat,
  ProductConversionStat,
  ProductDayStat,
  ProductEngagement,
  ProductFormStat,
  ProductGeoStat,
  ProductHeatmapCell,
  ProductIntent,
  ProductJourney,
  ProductPageStat,
  ProductReferrerUrlStat,
  ProductRevenueSummary,
  ProductScrollStat,
} from "@/lib/analytics/product/summary"
import { ProviderExecutionError } from "@/lib/runtime/router/adapter"
import {
  MAX_LABEL_CHARS,
  MAX_PATH_CHARS,
  eventNameFor,
  normaliseKind,
  normaliseLabel,
  normalisePath,
  normaliseRole,
} from "@/lib/analytics/product/normalize"
import {
  channelFor,
  isPiiLikeKey,
  normaliseClickPosition,
  normaliseFirstTouch,
  normaliseForm,
  normaliseGeo,
  normaliseReferrerUrl,
  normaliseRevenue,
  normaliseScrollDepth,
  normaliseUtm,
  parseUtmFromUrl,
  referrerHostOf,
  type AnalyticsGeo,
} from "@/lib/analytics/product/attribution"
import { DEFAULT_ANALYTICS_RETENTION_DAYS, analyticsRetentionDays, maxAnalyticsWindowDays } from "@/lib/analytics/product/retention"

/**
 * Atai Runtime — first-party analytics request/response mapper (server-only).
 *
 * Serves `analytics`/`track`, `summary`, `funnel`, `retention`, `timeline`, `query`
 * and `export`. Events are scoped to the
 * authenticated project (the trusted project id comes from the runtime context,
 * never from request input). Strict schemas; unknown fields are rejected, and
 * event properties are reduced to bounded scalar app data so credentials or raw
 * payloads can never be persisted.
 *
 * @module lib/runtime/router/adapters/analytics/mapper
 */

/** Default events retention. The effective value is `analyticsRetentionDays()`. */
export const ANALYTICS_RETENTION_DAYS = DEFAULT_ANALYTICS_RETENTION_DAYS

const MAX_EVENTS_PER_REQUEST = 100
const MAX_EVENT_NAME_CHARS = 100
const MAX_VISITOR_ID_CHARS = 200
const MAX_PROPERTY_KEYS = 20
const MAX_PROPERTY_STRING_CHARS = 500
const MAX_PROPERTIES_BYTES = 8 * 1024
/** Client clocks are trusted only within this skew; otherwise server time wins. */
const MAX_PAST_SKEW_MS = 7 * 24 * 60 * 60 * 1000
const MAX_FUTURE_SKEW_MS = 5 * 60 * 1000

const CREDENTIAL_LIKE_KEY = /(api[_-]?key|token|secret|authorization|password|credential|cookie)/i

const MAX_SESSION_ID_CHARS = 200
const MAX_DURATION_MS = 24 * 60 * 60 * 1000

const EventSchema = z
  .object({
    name: z.string().min(1).max(MAX_EVENT_NAME_CHARS),
    /** page_view | click | page_leave | session_start | conversion | custom */
    kind: z.string().max(32).optional(),
    visitorId: z.string().min(1).max(MAX_VISITOR_ID_CHARS).optional(),
    /** Known end user (the app's own user id), for server↔browser correlation. */
    userId: z.string().min(1).max(MAX_VISITOR_ID_CHARS).optional(),
    /** Per-event idempotency id; a retry with the same id is dropped. */
    eventId: z.string().min(1).max(MAX_VISITOR_ID_CHARS).optional(),
    sessionId: z.string().min(1).max(MAX_SESSION_ID_CHARS).optional(),
    /** Path or full URL; normalised to a grouped route server-side. */
    path: z.string().max(2_000).optional(),
    referrer: z.string().max(2_000).optional(),
    utm: z
      .object({
        source: z.string().max(120).optional(),
        medium: z.string().max(120).optional(),
        campaign: z.string().max(120).optional(),
        term: z.string().max(120).optional(),
        content: z.string().max(120).optional(),
      })
      .strict()
      .optional(),
    firstTouch: z
      .object({
        referrer: z.string().max(2_000).optional(),
        referrerHost: z.string().max(200).optional(),
        landingPath: z.string().max(2_000).optional(),
        channel: z.string().max(40).optional(),
        utm: z
          .object({
            source: z.string().max(120).optional(),
            medium: z.string().max(120).optional(),
            campaign: z.string().max(120).optional(),
            term: z.string().max(120).optional(),
            content: z.string().max(120).optional(),
          })
          .strict()
          .optional(),
        timestamp: z.number().finite().optional(),
      })
      .strict()
      .optional(),
    geo: z
      .object({
        country: z.string().max(2).optional(),
        region: z.string().max(80).optional(),
        city: z.string().max(80).optional(),
      })
      .strict()
      .optional(),
    /** Coarse device class; a supplied value is trusted only if recognised. */
    device: z.string().max(16).optional(),
    /**
     * Older snippet versions sent a channel. The server always derives it from
     * UTM and the referrer, so this is accepted for compatibility and ignored.
     */
    channel: z.string().max(40).optional(),
    durationMs: z.number().finite().min(0).max(MAX_DURATION_MS).optional(),
    scrollDepth: z.number().finite().min(0).max(100).optional(),
    form: z
      .object({
        id: z.string().max(120).optional(),
        step: z.string().max(80).optional(),
        status: z.enum(["start", "submit", "abandon", "error"]).optional(),
      })
      .strict()
      .optional(),
    rageClick: z.boolean().optional(),
    deadClick: z.boolean().optional(),
    clickPosition: z
      .object({ xPct: z.number().finite(), yPct: z.number().finite() })
      .strict()
      .optional(),
    revenue: z
      .object({ amount: z.number().finite().min(0), currency: z.string().min(3).max(3) })
      .strict()
      .optional(),
    element: z
      .object({
        role: z.string().max(64).optional(),
        label: z.string().max(500).optional(),
      })
      .strict()
      .optional(),
    properties: z.record(z.string(), z.unknown()).optional(),
    /** Epoch ms; clamped server-side to a sane window around now. */
    timestamp: z.number().finite().optional(),
  })
  .strict()

export const AnalyticsTrackInputSchema = z
  .object({
    events: z.array(EventSchema).min(1).max(MAX_EVENTS_PER_REQUEST),
  })
  .strict()

export const AnalyticsSummaryInputSchema = z
  .object({
    /** Look-back window in days (1–90). Defaults to 7. */
    windowDays: z.number().int().min(1).max(maxAnalyticsWindowDays()).optional(),
  })
  .strict()

export type AnalyticsTrackInput = z.infer<typeof AnalyticsTrackInputSchema>
export type AnalyticsSummaryInput = z.infer<typeof AnalyticsSummaryInputSchema>

export interface AnalyticsTrackResultData {
  /** How many events were persisted. */
  accepted: number
}

export interface AnalyticsTopEvent {
  name: string
  count: number
}

export interface AnalyticsDailyBucket {
  /** UTC calendar day (YYYY-MM-DD). */
  date: string
  events: number
  visitors: number
}

export interface AnalyticsSummaryResultData {
  windowDays: number
  /** Start of the window (epoch ms). */
  since: number
  /** True when the read hit its event cap; numbers are a floor. */
  sampled: boolean
  /** Every usable event in the window. */
  totalEvents: number
  pageViews: number
  sessions: number
  uniqueVisitors: number
  returningVisitors: number
  newVisitors: number
  pagesPerSession: number
  /** Share of sessions that ended after a single page view (0–1). */
  bounceRate: number
  /** Median active time in a session, when page-leave events reported it. */
  medianSessionMs?: number
  topEvents: AnalyticsTopEvent[]
  topPages: ProductPageStat[]
  entryPages: Array<{ path: string; sessions: number }>
  exitPages: Array<{ path: string; sessions: number }>
  topClicks: ProductClickStat[]
  daily: ProductDayStat[]
  devices: Array<{ device: string; sessions: number }>
  referrers: Array<{ host: string; sessions: number }>
  /** Sessions that arrived with no external referrer. */
  directSessions: number
  journeys: ProductJourney[]
  /** Every event name and its count, including page_view/click/page_leave. */
  eventCounts: AnalyticsTopEvent[]
  customEvents: AnalyticsTopEvent[]
  /** Events the app recorded with `kind: "conversion"`. */
  conversions: AnalyticsTopEvent[]
  signals: string[]
  channels: ProductAttributionStat[]
  firstTouchChannels: ProductAttributionStat[]
  campaigns: ProductCampaignStat[]
  referrerUrls: ProductReferrerUrlStat[]
  geo: { countries: ProductGeoStat[]; regions: ProductGeoStat[]; cities: ProductGeoStat[] }
  revenue: ProductRevenueSummary
  conversionStats: ProductConversionStat[]
  uniqueConverters: number
  conversionRate: number
  scroll: ProductScrollStat
  forms: ProductFormStat[]
  engagement: ProductEngagement
  heatmap: ProductHeatmapCell[]
  intent: ProductIntent
}

function invalidInput(message: string): ProviderExecutionError {
  return new ProviderExecutionError(
    "unsupported_operation",
    "The request body is invalid for this capability.",
    `analytics ${message}`,
  )
}

/** Reduce arbitrary properties to bounded scalar app data (never secrets). */
function sanitizeProperties(
  raw: Record<string, unknown> | undefined,
): Record<string, string | number | boolean> | undefined {
  if (!raw) return undefined
  const out: Record<string, string | number | boolean> = {}
  for (const [key, value] of Object.entries(raw)) {
    if (Object.keys(out).length >= MAX_PROPERTY_KEYS) break
    if (CREDENTIAL_LIKE_KEY.test(key) || isPiiLikeKey(key)) continue
    if (typeof value === "string") {
      out[key] = value.slice(0, MAX_PROPERTY_STRING_CHARS)
    } else if (typeof value === "number" && Number.isFinite(value)) {
      out[key] = value
    } else if (typeof value === "boolean") {
      out[key] = value
    }
    // Objects/arrays/null are dropped — properties stay scalar and bounded.
  }
  if (Object.keys(out).length === 0) return undefined
  if (Buffer.byteLength(JSON.stringify(out), "utf8") > MAX_PROPERTIES_BYTES) {
    throw invalidInput("properties must serialize to at most 8KB")
  }
  return out
}

function clampTimestamp(raw: number | undefined, now: number): number {
  if (raw === undefined || !Number.isFinite(raw)) return now
  if (raw < now - MAX_PAST_SKEW_MS || raw > now + MAX_FUTURE_SKEW_MS) return now
  return Math.round(raw)
}

/**
 * Validate and normalize a track request into persistable documents. The
 * trusted project id and environment come from the authenticated runtime
 * context — a caller can never write events into another project.
 */
export interface AnalyticsEventContext {
  /** Coarse geography from the edge request, when one is available. */
  geo?: AnalyticsGeo
}

export function toAnalyticsEvents(
  input: unknown,
  projectId: string,
  environment: "development" | "production",
  now: number,
  context: AnalyticsEventContext = {},
): AnalyticsEventDoc[] {
  const parsed = AnalyticsTrackInputSchema.safeParse(input)
  if (!parsed.success) {
    const issue = parsed.error.issues[0]
    throw invalidInput(
      `track input validation failed: ${issue?.path.join(".") ?? "unknown"} ${issue?.message ?? ""}`.trim(),
    )
  }
  const retentionDays = analyticsRetentionDays()
  const expiresAt = new Date(now + retentionDays * 24 * 60 * 60 * 1000)
  return parsed.data.events.map((event) => {
    const rawName = event.name.trim()
    if (!rawName) throw invalidInput("event name must not be blank")
    const kind = normaliseKind(event.kind)
    const visitorId = event.visitorId?.trim()
    const userId = event.userId?.trim()
    const eventId = event.eventId?.trim()
    const sessionId = event.sessionId?.trim()
    const path = normalisePath(event.path)
    const referrer = normaliseReferrerUrl(event.referrer)
    const referrerHost = referrerHostOf(referrer) ?? referrerHostOf(event.referrer)
    const utm = normaliseUtm(event.utm) ?? parseUtmFromUrl(event.referrer) ?? parseUtmFromUrl(event.path)
    const firstTouch = normaliseFirstTouch(event.firstTouch)
    const channel = channelFor(utm, referrerHost, referrer)
    const geo = normaliseGeo(context.geo) ?? normaliseGeo(event.geo)
    const revenue = normaliseRevenue(event.revenue)
    const device =
      event.device === "mobile" || event.device === "tablet" || event.device === "desktop"
        ? event.device
        : undefined
    const role = normaliseRole(event.element?.role)
    const label = normaliseLabel(event.element?.label)
    const properties = sanitizeProperties(event.properties)
    const scrollDepth = normaliseScrollDepth(event.scrollDepth)
    const form = normaliseForm(event.form)
    const clickPosition = normaliseClickPosition(event.clickPosition)
    return {
      projectId,
      environment,
      kind,
      name: eventNameFor(kind, rawName).slice(0, MAX_EVENT_NAME_CHARS),
      ...(visitorId ? { visitorId: visitorId.slice(0, MAX_VISITOR_ID_CHARS) } : {}),
      ...(userId ? { userId: userId.slice(0, MAX_VISITOR_ID_CHARS) } : {}),
      ...(eventId ? { eventId: eventId.slice(0, MAX_VISITOR_ID_CHARS) } : {}),
      ...(sessionId ? { sessionId: sessionId.slice(0, MAX_SESSION_ID_CHARS) } : {}),
      ...(path ? { path: path.slice(0, MAX_PATH_CHARS) } : {}),
      ...(referrer ? { referrer } : {}),
      ...(referrerHost ? { referrerHost } : {}),
      ...(utm ? { utm } : {}),
      channel,
      ...(firstTouch ? { firstTouch } : {}),
      ...(geo ? { geo } : {}),
      ...(device ? { device } : {}),
      ...(event.durationMs !== undefined ? { durationMs: Math.round(event.durationMs) } : {}),
      ...(scrollDepth !== undefined ? { scrollDepth } : {}),
      ...(form ? { form } : {}),
      ...(event.rageClick ? { rageClick: true } : {}),
      ...(event.deadClick ? { deadClick: true } : {}),
      ...(clickPosition ? { clickPosition } : {}),
      ...(revenue ? revenue : {}),
      ...(role || label ? { element: { ...(role ? { role } : {}), ...(label ? { label: label.slice(0, MAX_LABEL_CHARS) } : {}) } } : {}),
      ...(properties ? { properties } : {}),
      timestamp: clampTimestamp(event.timestamp, now),
      recordedAt: now,
      expiresAt,
    }
  })
}

export function parseSummaryWindow(input: unknown): number {
  const parsed = AnalyticsSummaryInputSchema.safeParse(input ?? {})
  if (!parsed.success) {
    const issue = parsed.error.issues[0]
    throw invalidInput(
      `summary input validation failed: ${issue?.path.join(".") ?? "unknown"} ${issue?.message ?? ""}`.trim(),
    )
  }
  return parsed.data.windowDays ?? 7
}

export function toTrackResult(accepted: number): ProviderExecutionResponse<AnalyticsTrackResultData> {
  return { provider: "atai", data: { accepted } }
}

export function toSummaryResult(
  data: AnalyticsSummaryResultData,
): ProviderExecutionResponse<AnalyticsSummaryResultData> {
  return { provider: "atai", data }
}
const ProductFilterSchema = z
  .object({
    path: z.string().max(300).optional(),
    event: z.string().max(100).optional(),
    device: z.enum(["mobile", "tablet", "desktop"]).optional(),
    channel: z.string().max(40).optional(),
    country: z.string().max(2).optional(),
    referrerHost: z.string().max(200).optional(),
    userId: z.string().max(200).optional(),
    visitorId: z.string().max(200).optional(),
    sessionId: z.string().max(200).optional(),
  })
  .strict()

export const AnalyticsFunnelInputSchema = z
  .object({
    windowDays: z.number().int().min(1).max(maxAnalyticsWindowDays()).optional(),
    steps: z
      .array(z.object({ type: z.enum(["page", "event"]), value: z.string().min(1).max(300) }).strict())
      .min(2)
      .max(8),
    scope: z.enum(["session", "visitor"]).optional(),
    filters: ProductFilterSchema.optional(),
  })
  .strict()

export const AnalyticsRetentionInputSchema = z
  .object({
    windowDays: z.number().int().min(1).max(maxAnalyticsWindowDays()).optional(),
    unit: z.enum(["day", "week"]).optional(),
    periods: z.number().int().min(1).max(12).optional(),
    filters: ProductFilterSchema.optional(),
  })
  .strict()

export const AnalyticsTimelineInputSchema = z
  .object({
    windowDays: z.number().int().min(1).max(maxAnalyticsWindowDays()).optional(),
    limit: z.number().int().min(1).max(100).optional(),
    filters: ProductFilterSchema.optional(),
  })
  .strict()

export const AnalyticsQueryInputSchema = z
  .object({
    windowDays: z.number().int().min(1).max(maxAnalyticsWindowDays()).optional(),
    limit: z.number().int().min(1).max(5_000).optional(),
    filters: ProductFilterSchema.optional(),
  })
  .strict()

export type AnalyticsFunnelInput = z.infer<typeof AnalyticsFunnelInputSchema>
export type AnalyticsRetentionInput = z.infer<typeof AnalyticsRetentionInputSchema>
export type AnalyticsTimelineInput = z.infer<typeof AnalyticsTimelineInputSchema>
export type AnalyticsQueryInput = z.infer<typeof AnalyticsQueryInputSchema>

export interface AnalyticsQueryResultData {
  sampled: boolean
  events: Array<{
    name: string
    kind: string
    path?: string
    timestamp: number
    visitorId?: string
    userId?: string
    sessionId?: string
    channel?: string
    referrer?: string
    referrerHost?: string
    utm?: Record<string, string>
    firstTouch?: Record<string, unknown>
    durationMs?: number
    country?: string
    region?: string
    city?: string
    revenueMinor?: number
    currency?: string
    scrollDepth?: number
    form?: Record<string, unknown>
    rageClick?: boolean
    deadClick?: boolean
    clickPosition?: { xPct: number; yPct: number }
    element?: Record<string, unknown>
    properties?: Record<string, string | number | boolean>
  }>
}
