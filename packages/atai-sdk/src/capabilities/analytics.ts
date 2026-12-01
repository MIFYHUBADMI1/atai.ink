/**
 * Atai SDK — Analytics capability.
 *
 * Provider-neutral product analytics (`analytics`/`track`, `summary`, `funnel`,
 * `retention`, `timeline`, `query`).
 * Events are scoped to the project behind the API key and stay inside Atai — the
 * application never learns which storage runs behind the runtime, and no
 * third-party analytics key is ever needed.
 *
 * @module capabilities/analytics
 */

import { AtaiError } from "../errors.js"
import { execute } from "../transport.js"
import type { ResolvedConfig } from "../config.js"
import type {
  AnalyticsFunnelInput,
  AnalyticsFunnelResult,
  AnalyticsQueryInput,
  AnalyticsQueryResult,
  AnalyticsRetentionInput,
  AnalyticsRetentionResult,
  AnalyticsSummaryInput,
  AnalyticsSummaryResult,
  AnalyticsTimelineInput,
  AnalyticsTimelineResult,
  AnalyticsTrackInput,
  AnalyticsTrackResult,
  AtaiRequestOptions,
} from "../types.js"

const MAX_EVENTS_PER_CALL = 100
const MAX_EVENT_NAME_CHARS = 100
const MAX_ID_CHARS = 200
const MAX_PROPERTY_KEYS = 20
const MAX_PROPERTY_STRING_CHARS = 500
const MAX_PROPERTIES_BYTES = 8 * 1024
const ALLOWED_KINDS = new Set(["page_view", "click", "page_leave", "session_start", "conversion", "custom"])

function invalid(index: number, field: string, rule: string): AtaiError {
  return new AtaiError("atai_invalid_request", `Analytics event ${index}: ${field} ${rule}.`)
}

function byteLength(value: string): number {
  return typeof TextEncoder !== "undefined" ? new TextEncoder().encode(value).length : value.length
}

/** Client-side validation (developer experience only; the server is authoritative). */
function validateTrackInput(input: AnalyticsTrackInput): void {
  if (input === null || typeof input !== "object" || !Array.isArray(input.events) || input.events.length === 0) {
    throw new AtaiError("atai_invalid_request", "Analytics track requires a non-empty `events` array.")
  }
  if (input.events.length > MAX_EVENTS_PER_CALL) {
    throw new AtaiError("atai_invalid_request", `Analytics track accepts at most ${MAX_EVENTS_PER_CALL} events per call.`)
  }
  input.events.forEach((event, index) => {
    if (event === null || typeof event !== "object") throw invalid(index, "event", "must be an object")
    if (typeof event.name !== "string" || event.name.trim().length === 0) {
      throw invalid(index, "name", "must be a non-empty string")
    }
    if (event.name.length > MAX_EVENT_NAME_CHARS) {
      throw invalid(index, "name", `must be at most ${MAX_EVENT_NAME_CHARS} characters`)
    }
    if (event.kind !== undefined && !ALLOWED_KINDS.has(event.kind)) {
      throw invalid(index, "kind", `must be one of ${[...ALLOWED_KINDS].join(", ")}`)
    }
    for (const field of ["visitorId", "userId", "sessionId", "eventId"] as const) {
      const value = event[field]
      if (value !== undefined && (typeof value !== "string" || value.length === 0 || value.length > MAX_ID_CHARS)) {
        throw invalid(index, field, `must be a string of 1–${MAX_ID_CHARS} characters`)
      }
    }
    if (event.properties !== undefined) {
      if (event.properties === null || typeof event.properties !== "object" || Array.isArray(event.properties)) {
        throw invalid(index, "properties", "must be an object")
      }
      const entries = Object.entries(event.properties)
      if (entries.length > MAX_PROPERTY_KEYS) {
        throw invalid(index, "properties", `accepts at most ${MAX_PROPERTY_KEYS} keys`)
      }
      for (const [key, value] of entries) {
        if (typeof value === "string" && value.length > MAX_PROPERTY_STRING_CHARS) {
          throw invalid(index, `properties.${key}`, `must be at most ${MAX_PROPERTY_STRING_CHARS} characters`)
        }
        if (typeof value !== "string" && typeof value !== "number" && typeof value !== "boolean") {
          throw invalid(index, `properties.${key}`, "must be a string, number or boolean")
        }
      }
      if (byteLength(JSON.stringify(event.properties)) > MAX_PROPERTIES_BYTES) {
        throw invalid(index, "properties", `must serialize to at most ${MAX_PROPERTIES_BYTES} bytes`)
      }
    }
  })
}

/** The Atai analytics capability. Exposed as `atai.analytics` on the client. */
export class AnalyticsCapability {
  constructor(private readonly config: ResolvedConfig) {}

  /** Record a batch of product-analytics events (`analytics`/`track`). */
  async track(input: AnalyticsTrackInput, options?: AtaiRequestOptions): Promise<AnalyticsTrackResult> {
    validateTrackInput(input)

    const body = {
      capability: "analytics",
      operation: "track",
      input: {
        events: input.events.map((event) => ({
          name: event.name,
          ...(event.kind !== undefined ? { kind: event.kind } : {}),
          ...(event.visitorId !== undefined ? { visitorId: event.visitorId } : {}),
          ...(event.userId !== undefined ? { userId: event.userId } : {}),
          ...(event.eventId !== undefined ? { eventId: event.eventId } : {}),
          ...(event.sessionId !== undefined ? { sessionId: event.sessionId } : {}),
          ...(event.path !== undefined ? { path: event.path } : {}),
          ...(event.referrer !== undefined ? { referrer: event.referrer } : {}),
          ...(event.utm !== undefined ? { utm: event.utm } : {}),
          ...(event.firstTouch !== undefined ? { firstTouch: event.firstTouch } : {}),
          ...(event.geo !== undefined ? { geo: event.geo } : {}),
          ...(event.device !== undefined ? { device: event.device } : {}),
          ...(event.durationMs !== undefined ? { durationMs: event.durationMs } : {}),
          ...(event.scrollDepth !== undefined ? { scrollDepth: event.scrollDepth } : {}),
          ...(event.form !== undefined ? { form: event.form } : {}),
          ...(event.rageClick !== undefined ? { rageClick: event.rageClick } : {}),
          ...(event.deadClick !== undefined ? { deadClick: event.deadClick } : {}),
          ...(event.clickPosition !== undefined ? { clickPosition: event.clickPosition } : {}),
          ...(event.revenue !== undefined ? { revenue: event.revenue } : {}),
          ...(event.element !== undefined ? { element: event.element } : {}),
          ...(event.properties !== undefined ? { properties: event.properties } : {}),
          ...(event.timestamp !== undefined ? { timestamp: event.timestamp } : {}),
        })),
      },
    }

    const idempotencyKey = options?.idempotencyKey ?? input.idempotencyKey
    const { envelope } = await execute<typeof body, AnalyticsTrackResult>(this.config, {
      path: "",
      method: "POST",
      body,
      options: idempotencyKey ? { ...options, idempotencyKey } : options,
    })

    return assertTrackResult(envelope.data.data)
  }

  /**
   * Link an anonymous browser visitor to a known user. Records one
   * `identify` event carrying both ids, so conversions sent later with the
   * same `userId` join the page views recorded with the same `visitorId`.
   */
  async identify(
    input: { userId: string; visitorId?: string; sessionId?: string },
    options?: AtaiRequestOptions,
  ): Promise<AnalyticsTrackResult> {
    if (!input || typeof input.userId !== "string" || input.userId.trim().length === 0) {
      throw new AtaiError("atai_invalid_request", "Analytics identify requires a non-empty `userId`.")
    }
    return this.track(
      {
        events: [
          {
            name: "identify",
            kind: "custom",
            userId: input.userId,
            ...(input.visitorId !== undefined ? { visitorId: input.visitorId } : {}),
            ...(input.sessionId !== undefined ? { sessionId: input.sessionId } : {}),
          },
        ],
      },
      options,
    )
  }

  /** Read a retention/activity summary for this project (`analytics`/`summary`). */
  async summary(input?: AnalyticsSummaryInput, options?: AtaiRequestOptions): Promise<AnalyticsSummaryResult> {
    const body = {
      capability: "analytics",
      operation: "summary",
      input: {
        ...(input?.windowDays !== undefined ? { windowDays: input.windowDays } : {}),
      },
    }

    const { envelope } = await execute<typeof body, AnalyticsSummaryResult>(this.config, {
      path: "",
      method: "POST",
      body,
      options,
    })

    return assertSummaryResult(envelope.data.data)
  }

  /** Measure how many visitors reach each step of a flow (`analytics`/`funnel`). */
  async funnel(input: AnalyticsFunnelInput, options?: AtaiRequestOptions): Promise<AnalyticsFunnelResult> {
    if (!input || !Array.isArray(input.steps) || input.steps.length < 2) {
      throw new AtaiError("atai_invalid_request", "Analytics funnel requires at least two steps.")
    }
    return this.executeRead<AnalyticsFunnelResult>("funnel", input, options)
  }

  /** Cohort retention by day or week (`analytics`/`retention`). */
  async retention(input?: AnalyticsRetentionInput, options?: AtaiRequestOptions): Promise<AnalyticsRetentionResult> {
    return this.executeRead<AnalyticsRetentionResult>("retention", input ?? {}, options)
  }

  /** Recent sessions, event by event (`analytics`/`timeline`). */
  async timeline(input?: AnalyticsTimelineInput, options?: AtaiRequestOptions): Promise<AnalyticsTimelineResult> {
    return this.executeRead<AnalyticsTimelineResult>("timeline", input ?? {}, options)
  }

  /** Raw normalized events for an export (`analytics`/`query`). */
  async query(input?: AnalyticsQueryInput, options?: AtaiRequestOptions): Promise<AnalyticsQueryResult> {
    return this.executeRead<AnalyticsQueryResult>("query", input ?? {}, options)
  }

  private async executeRead<T>(operation: string, input: object, options?: AtaiRequestOptions): Promise<T> {
    const body = { capability: "analytics", operation, input }
    const { envelope } = await execute<typeof body, T>(this.config, { path: "", method: "POST", body, options })
    return envelope.data.data
  }
}

function emptySummaryDefaults(result: AnalyticsSummaryResult): AnalyticsSummaryResult {
  return {
    ...result,
    topEvents: result.topEvents ?? [],
    topPages: result.topPages ?? [],
    entryPages: result.entryPages ?? [],
    exitPages: result.exitPages ?? [],
    topClicks: result.topClicks ?? [],
    daily: result.daily ?? [],
    devices: result.devices ?? [],
    referrers: result.referrers ?? [],
    journeys: result.journeys ?? [],
    eventCounts: result.eventCounts ?? [],
    customEvents: result.customEvents ?? [],
    conversions: result.conversions ?? [],
    signals: result.signals ?? [],
    channels: result.channels ?? [],
    firstTouchChannels: result.firstTouchChannels ?? [],
    campaigns: result.campaigns ?? [],
    referrerUrls: result.referrerUrls ?? [],
    geo: result.geo ?? { countries: [], regions: [], cities: [] },
    revenue: result.revenue ?? { byCurrency: [] },
    conversionStats: result.conversionStats ?? [],
    uniqueConverters: result.uniqueConverters ?? 0,
    conversionRate: result.conversionRate ?? 0,
    scroll: result.scroll ?? { samples: 0, byPage: [] },
    forms: result.forms ?? [],
    engagement: result.engagement ?? { rageClicks: 0, deadClicks: 0, topRageTargets: [], topDeadTargets: [] },
    heatmap: result.heatmap ?? [],
    intent: result.intent ?? { averageScore: 0, high: 0, medium: 0, low: 0 },
  }
}

/** Narrow runtime check on the returned payload (server responses are never trusted blindly). */
function assertTrackResult(payload: unknown): AnalyticsTrackResult {
  const p = payload as Record<string, unknown> | null
  if (typeof p !== "object" || p === null || typeof p.accepted !== "number") {
    throw new AtaiError("atai_invalid_response", "The Atai Runtime API returned an unexpected response shape.")
  }
  return payload as unknown as AnalyticsTrackResult
}

function assertSummaryResult(payload: unknown): AnalyticsSummaryResult {
  const p = payload as Record<string, unknown> | null
  const valid =
    typeof p === "object" &&
    p !== null &&
    typeof p.windowDays === "number" &&
    typeof p.totalEvents === "number" &&
    typeof p.uniqueVisitors === "number" &&
    typeof p.returningVisitors === "number" &&
    typeof p.newVisitors === "number" &&
    typeof p.pageViews === "number" &&
    typeof p.sessions === "number" &&
    typeof p.bounceRate === "number"
  if (!valid) {
    throw new AtaiError("atai_invalid_response", "The Atai Runtime API returned an unexpected response shape.")
  }
  // Older runtimes may omit newer fields. Default them instead of lying with
  // `undefined` where the type promises an array.
  return emptySummaryDefaults(payload as AnalyticsSummaryResult)
}
