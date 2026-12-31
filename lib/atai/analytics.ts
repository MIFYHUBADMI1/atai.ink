import "server-only"

import { cookies } from "next/headers"
import { logger } from "@/lib/logging/logger"

/**
 * atai.ink's own connection to Atai.
 *
 * Sends the authenticated health check that Atai records as the business
 * handshake, plus product-analytics events for this site. It uses the Runtime
 * API over plain HTTP — the connection guide's "Plain HTTP, no SDK" path — so
 * no ESM-only SDK is pulled into shared server code. The requests are the same
 * ones `atai.health.check()` and `atai.analytics.track()` make.
 *
 * Every call is best-effort: a missing key is a no-op, and a failure is logged
 * but never thrown, so tracking can never fail signup, checkout or a webhook.
 * The runtime key lives only in the server environment (`ATAI_API_KEY`); the
 * browser uses the publishable key (`NEXT_PUBLIC_ATAI_PUBLISHABLE_KEY`).
 */

export interface AtaiAnalyticsEvent {
  name: string
  kind?: "conversion" | "custom"
  userId?: string
  visitorId?: string
  path?: string
  properties?: Record<string, string | number | boolean>
  revenue?: { amount: number; currency: string }
}

/** The canonical runtime origin; override with `ATAI_BASE_URL` if needed. */
const DEFAULT_BASE_URL = "https://atai.ink"
const TRACK_TIMEOUT_MS = 8_000
const HEALTH_TIMEOUT_MS = 5_000

/** Set by `AtaiVisitorLink` from the snippet's `localStorage.atai_vid`. */
const VISITOR_COOKIE = "atai_vid"
const VISITOR_ID_RE = /^[A-Za-z0-9._~-]{1,200}$/

function apiKey(): string | undefined {
  const key = process.env.ATAI_API_KEY?.trim()
  return key || undefined
}

export function isAtaiConfigured(): boolean {
  return Boolean(apiKey())
}

function baseUrl(): string {
  const configured = process.env.ATAI_BASE_URL?.trim()
  return (configured || DEFAULT_BASE_URL).replace(/\/+$/, "")
}

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs: number): Promise<Response | null> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    return await fetch(url, { ...init, signal: controller.signal })
  } catch (error) {
    logger.warn("atai.analytics", "request failed", {
      url,
      error: error instanceof Error ? error.message : String(error),
    })
    return null
  } finally {
    clearTimeout(timer)
  }
}

/**
 * The connection handshake — one authenticated call Atai records against this
 * business. Run at boot, not per request. Never throws.
 */
export async function probeAtaiConnection(): Promise<void> {
  const key = apiKey()
  if (!key) return
  const res = await fetchWithTimeout(
    `${baseUrl()}/api/runtime/v1/health`,
    { method: "GET", headers: { authorization: `Bearer ${key}` } },
    HEALTH_TIMEOUT_MS,
  )
  if (!res) return
  if (res.ok) {
    logger.info("atai.analytics", "connection confirmed")
  } else {
    logger.warn("atai.analytics", "health check rejected", { status: res.status })
  }
}

/** Record product-analytics events. Never throws. */
export async function trackAtaiEvents(events: AtaiAnalyticsEvent[]): Promise<void> {
  const key = apiKey()
  if (!key || events.length === 0) return
  const res = await fetchWithTimeout(
    `${baseUrl()}/api/runtime/v1`,
    {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({ capability: "analytics", operation: "track", input: { events } }),
    },
    TRACK_TIMEOUT_MS,
  )
  if (res && !res.ok) {
    logger.warn("atai.analytics", "track rejected", { status: res.status })
  }
}

/**
 * The anonymous visitor id the browser mirrored into a first-party cookie, so a
 * server conversion joins the page views that led to it. `cookies()` is called
 * synchronously at the top of the caller (still inside the request) because the
 * tracking promise itself is drained after the response; outside a request
 * scope — a webhook, a script, a test — there is no browser and no id.
 */
async function currentVisitorId(): Promise<string | undefined> {
  let raw: string | undefined
  try {
    raw = (await cookies()).get(VISITOR_COOKIE)?.value
  } catch {
    return undefined
  }
  if (!raw) return undefined
  try {
    const id = decodeURIComponent(raw).trim()
    return VISITOR_ID_RE.test(id) ? id : undefined
  } catch {
    return undefined
  }
}

/** A new account is a conversion; the user id joins later server events. */
export async function trackAtaiSignup(userId: string): Promise<void> {
  const visitorId = await currentVisitorId()
  return trackAtaiEvents([
    {
      name: "signup",
      kind: "conversion",
      userId,
      ...(visitorId ? { visitorId } : {}),
      path: "/signup",
    },
  ])
}

/**
 * A completed payment. The store keeps amounts as integer minor units (cents);
 * the API expects major units, so the value is divided by 100 here.
 */
export async function trackAtaiPurchase(input: {
  userId: string
  amountMinor?: number
  currency?: string
  path?: string
}): Promise<void> {
  const visitorId = await currentVisitorId()
  const hasRevenue =
    typeof input.amountMinor === "number" && input.amountMinor > 0 && Boolean(input.currency)
  return trackAtaiEvents([
    {
      name: "purchase",
      kind: "conversion",
      userId: input.userId,
      ...(visitorId ? { visitorId } : {}),
      ...(input.path ? { path: input.path } : {}),
      ...(hasRevenue
        ? { revenue: { amount: (input.amountMinor as number) / 100, currency: input.currency as string } }
        : {}),
    },
  ])
}
