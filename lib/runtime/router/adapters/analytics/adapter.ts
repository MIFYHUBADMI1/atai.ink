import "server-only"
import { z } from "zod"
import { logger } from "@/lib/logging/logger"
import type { ProviderExecutionRequest, ProviderExecutionResponse } from "@/runtime/contracts/router"
import { ProviderExecutionError, type RuntimeProviderAdapter } from "@/lib/runtime/router/adapter"
import {
  AnalyticsFunnelInputSchema,
  AnalyticsQueryInputSchema,
  AnalyticsRetentionInputSchema,
  AnalyticsTimelineInputSchema,
  parseSummaryWindow,
  toAnalyticsEvents,
  toSummaryResult,
  toTrackResult,
  type AnalyticsQueryResultData,
} from "./mapper"
import { computeSummary, recordEvents } from "./store"
import {
  getProductEventRows,
  getProductFunnel,
  getProductRetention,
  getProductTimeline,
} from "@/lib/analytics/product/service"

/**
 * Atai Runtime — first-party analytics provider adapter (server-only).
 *
 * Serves the provider-neutral `analytics` capability. The provider id is
 * "atai": this capability has no external upstream — events stay inside
 * atai.ink and are scoped to the authenticated project. Input validation and
 * normalization live in the mapper; persistence and aggregation live in the
 * store and the product read model.
 *
 * @module lib/runtime/router/adapters/analytics/adapter
 */

export const ANALYTICS_PROVIDER_ID = "atai"

const OPERATIONS = new Set(["track", "summary", "funnel", "retention", "timeline", "query", "export"])

function invalid(message: string): ProviderExecutionError {
  return new ProviderExecutionError("unsupported_operation", message, `analytics ${message}`)
}

function parseOrThrow<T>(schema: z.ZodType<T>, input: unknown): T {
  const parsed = schema.safeParse(input ?? {})
  if (!parsed.success) {
    const issue = parsed.error.issues[0]
    throw invalid(`input validation failed: ${issue?.path.join(".") ?? "unknown"} ${issue?.message ?? ""}`.trim())
  }
  return parsed.data
}

function toQueryResult(rows: Awaited<ReturnType<typeof getProductEventRows>>): AnalyticsQueryResultData {
  return {
    sampled: rows.sampled,
    events: rows.events.map((event) => ({
      name: event.name,
      kind: event.kind ?? "custom",
      ...(event.path ? { path: event.path } : {}),
      timestamp: event.timestamp,
      ...(event.visitorId ? { visitorId: event.visitorId } : {}),
      ...(event.userId ? { userId: event.userId } : {}),
      ...(event.sessionId ? { sessionId: event.sessionId } : {}),
      ...(event.channel ? { channel: event.channel } : {}),
      ...(event.referrer ? { referrer: event.referrer } : {}),
      ...(event.referrerHost ? { referrerHost: event.referrerHost } : {}),
      ...(event.utm ? { utm: event.utm as Record<string, string> } : {}),
      ...(event.firstTouch ? { firstTouch: event.firstTouch as Record<string, unknown> } : {}),
      ...(event.durationMs !== undefined ? { durationMs: event.durationMs } : {}),
      ...(event.geo?.country ? { country: event.geo.country } : {}),
      ...(event.geo?.region ? { region: event.geo.region } : {}),
      ...(event.geo?.city ? { city: event.geo.city } : {}),
      ...(event.revenueMinor !== undefined ? { revenueMinor: event.revenueMinor } : {}),
      ...(event.currency ? { currency: event.currency } : {}),
      ...(event.scrollDepth !== undefined ? { scrollDepth: event.scrollDepth } : {}),
      ...(event.form ? { form: event.form as Record<string, unknown> } : {}),
      ...(event.rageClick ? { rageClick: true } : {}),
      ...(event.deadClick ? { deadClick: true } : {}),
      ...(event.clickPosition ? { clickPosition: event.clickPosition } : {}),
      ...(event.element ? { element: event.element as Record<string, unknown> } : {}),
      ...(event.properties ? { properties: event.properties } : {}),
    })),
  }
}

class AnalyticsAdapter implements RuntimeProviderAdapter {
  readonly provider = ANALYTICS_PROVIDER_ID

  supports(capability: string, operation: string): boolean {
    return capability === "analytics" && OPERATIONS.has(operation)
  }

  async execute(request: ProviderExecutionRequest): Promise<ProviderExecutionResponse> {
    const startedAt = Date.now()
    const { projectId, environment } = request.auth
    const operation = request.request.operation

    try {
      let response: ProviderExecutionResponse
      if (operation === "track") {
        const events = toAnalyticsEvents(request.request.input, projectId, environment, Date.now())
        const accepted = await recordEvents(events)
        response = toTrackResult(accepted)
      } else if (operation === "summary") {
        const windowDays = parseSummaryWindow(request.request.input)
        const summary = await computeSummary(projectId, windowDays)
        response = toSummaryResult(summary)
      } else if (operation === "funnel") {
        const input = parseOrThrow(AnalyticsFunnelInputSchema, request.request.input)
        const funnel = await getProductFunnel(projectId, input.steps, {
          windowDays: input.windowDays,
          scope: input.scope,
          filter: input.filters,
        })
        response = { provider: this.provider, data: funnel }
      } else if (operation === "retention") {
        const input = parseOrThrow(AnalyticsRetentionInputSchema, request.request.input)
        const retention = await getProductRetention(projectId, {
          windowDays: input.windowDays,
          unit: input.unit,
          periods: input.periods,
          filter: input.filters,
        })
        response = { provider: this.provider, data: retention }
      } else if (operation === "timeline") {
        const input = parseOrThrow(AnalyticsTimelineInputSchema, request.request.input)
        const timeline = await getProductTimeline(projectId, {
          windowDays: input.windowDays,
          limit: input.limit,
          filter: input.filters,
        })
        response = { provider: this.provider, data: { sessions: timeline } }
      } else if (operation === "query" || operation === "export") {
        const input = parseOrThrow(AnalyticsQueryInputSchema, request.request.input)
        const rows = await getProductEventRows(projectId, {
          windowDays: input.windowDays,
          limit: input.limit,
          filter: input.filters,
        })
        response = { provider: this.provider, data: toQueryResult(rows) }
      } else {
        throw invalid(`operation ${operation} is not supported`)
      }
      logger.info("runtime.analytics", "provider execution complete", {
        requestId: request.requestId,
        provider: this.provider,
        capability: request.request.capability,
        operation,
        latencyMs: Date.now() - startedAt,
      })
      return response
    } catch (e) {
      // Input-shaped rejections are already normalized (actionable, neutral).
      if (e instanceof ProviderExecutionError) throw e
      // A persistence/aggregation fault is an internal provider error — raw DB
      // detail stays server-side and never crosses the boundary.
      logger.error("runtime.analytics", "analytics execution failed", {
        requestId: request.requestId,
        operation,
        message: e instanceof Error ? e.message : String(e),
      })
      throw new ProviderExecutionError(
        "provider_error",
        "The analytics capability could not complete the request.",
        e instanceof Error ? e.message : String(e),
      )
    }
  }
}

/** The singleton adapter instance registered with the provider registry. */
export const analyticsAdapter = new AnalyticsAdapter()
