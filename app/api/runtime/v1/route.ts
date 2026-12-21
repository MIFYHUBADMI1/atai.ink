import { NextResponse } from "next/server"
import { authenticateRuntimeRequest } from "@/lib/runtime/auth/authenticate"
import {
  routeRuntimeRequest,
  routingFailureToAppError,
  RoutingError,
} from "@/lib/runtime/router/router"
import { listCapabilities } from "@/lib/runtime/router/capability-registry"
import { registerAllRuntimeAdapters } from "@/lib/runtime/router/adapters/register-all"
import { capabilityAvailability } from "@/lib/runtime/router/adapters/availability"
import { ok, handleRouteError, requestIdHeaders } from "@/lib/api/respond"
import { tryAcquireRuntimeSlot, releaseRuntimeSlot } from "@/lib/runtime/concurrency"
import { enforceProjectRuntimeLimits } from "@/lib/runtime/control/enforce-limits"
import { aiContext } from "@/lib/api/ai-context"
import { readJsonBody } from "@/lib/api/request-body"
import { authorizeRuntimeApi, entitlementDenial } from "@/lib/billing/entitlements/require"
import { formatRequestId } from "@/runtime/contracts/capabilities"
import { RUNTIME_ERROR_MESSAGES } from "@/runtime/contracts/errors"
import { AppError } from "@/lib/errors"

/**
 * Atai Runtime API — versioned route boundary (Phase 5).
 *
 * POST /api/runtime/v1
 *   Body: { capability, operation, input?, metadata? }
 *
 * The route is deliberately thin: authentication (Phase 4) → router
 * (Phase 5). No provider logic lives here; capability endpoints and real
 * adapters arrive in Phase 6+. This route exists under the /api/runtime/v1/
 * namespace that proxy.ts excludes from session-cookie gating (Bearer-key
 * authentication domain, documented in Phase 4).
 *
 * GET /api/runtime/v1
 *   Public capability discovery: which capabilities/operations the runtime
 *   knows about. This is registry metadata only — it does NOT promise any
 *   provider can serve them (adapters decide that per request).
 */

// Phase 6/10: register ALL production adapters (OpenRouter, ElevenLabs,
// Firecrawl, Resend, Supabase, Mapbox) with the Phase 5 provider
// registry — one idempotent call, no router changes. Module top-level runs
// once per server process, before any request is routed.
registerAllRuntimeAdapters()

/** Hard cap on untrusted runtime JSON (Phase 11 resource exhaustion). */
const MAX_RUNTIME_BODY_BYTES = 256 * 1024

/** A retryable failure is one where the same request can succeed later. */
const RETRYABLE_RUNTIME_CODES = new Set([
  "runtime_provider_error",
  "runtime_provider_timeout",
  "runtime_provider_rate_limited",
  "runtime_rate_limited",
  "runtime_billing_unavailable",
])

function runtimeFailure(input: {
  code: string
  message?: string
  status: number
  requestId: string
  capability?: string
  operation?: string
  retryAfterMs?: number
}): NextResponse {
  const retryable = RETRYABLE_RUNTIME_CODES.has(input.code)
  const retryAfterMs = input.retryAfterMs ?? (retryable ? 1_000 : undefined)
  const headers = new Headers(requestIdHeaders(input.requestId))
  if (retryAfterMs !== undefined) {
    headers.set("Retry-After", String(Math.max(1, Math.ceil(retryAfterMs / 1000))))
  }
  const message = input.message ?? (RUNTIME_ERROR_MESSAGES as Record<string, string>)[input.code] ?? "Request failed."
  return NextResponse.json(
    {
      ok: false,
      error: {
        code: input.code,
        message,
        requestId: input.requestId,
        ...(input.capability ? { capability: input.capability } : {}),
        ...(input.operation ? { operation: input.operation } : {}),
        retryable,
        ...(retryAfterMs !== undefined ? { retryAfterMs } : {}),
      },
    },
    { status: input.status, headers },
  )
}

function idempotencyKeyFrom(req: Request): string | undefined {
  const raw = req.headers.get("idempotency-key")?.trim()
  return raw ? raw.slice(0, 255) : undefined
}

function requestTarget(body: unknown): { capability?: string; operation?: string } {
  if (!body || typeof body !== "object") return {}
  const record = body as Record<string, unknown>
  return {
    ...(typeof record.capability === "string" ? { capability: record.capability } : {}),
    ...(typeof record.operation === "string" ? { operation: record.operation } : {}),
  }
}

function runtimeFailureFor(e: unknown, requestId: string, body?: unknown): NextResponse | null {
  const target = requestTarget(body)
  if (e instanceof RoutingError) {
    const mapped = routingFailureToAppError(e)
    return runtimeFailure({ code: mapped.code, message: mapped.message, status: mapped.status, requestId, ...target })
  }
  if (e instanceof AppError) {
    return runtimeFailure({
      code: e.code,
      message: e.message,
      status: e.status,
      requestId,
      ...target,
      ...(e.retryAfterSeconds !== undefined ? { retryAfterMs: e.retryAfterSeconds * 1000 } : {}),
    })
  }
  return null
}

export async function POST(req: Request) {
  let slot = false
  let requestId = formatRequestId()
  let body: unknown
  try {
    const contentLength = req.headers.get("content-length")
    if (contentLength && Number(contentLength) > MAX_RUNTIME_BODY_BYTES) {
      return runtimeFailure({
        code: "runtime_invalid_request",
        message: "The request body is too large.",
        status: 413,
        requestId,
      })
    }

    // 1–2. Phase 4 authentication → trusted context (reused, not duplicated).
    const auth = await authenticateRuntimeRequest(req)
    requestId = auth.requestId ?? requestId

    const runtimeDenied = entitlementDenial(await authorizeRuntimeApi(auth.userId))
    if (runtimeDenied) {
      return runtimeFailure({ code: runtimeDenied.code, message: runtimeDenied.message, status: 402, requestId })
    }

    await enforceProjectRuntimeLimits(auth)

    // Process-wide cap: hold the slot only after auth so invalid keys cannot
    // occupy provider-capacity. Fail-fast 429 — do not queue.
    slot = tryAcquireRuntimeSlot()
    if (!slot) {
      return runtimeFailure({
        code: "runtime_rate_limited",
        message: "The runtime is at capacity. Please retry shortly.",
        status: 429,
        requestId,
        retryAfterMs: 1_000,
      })
    }

    // 3. Parse the untrusted body (kept separate from trusted identity).
    try {
      body = await readJsonBody(req, MAX_RUNTIME_BODY_BYTES)
    } catch (error) {
      const tooLarge = error instanceof Error && "status" in error && error.status === 413
      return runtimeFailure({
        code: "runtime_invalid_request",
        message: tooLarge ? "The request body is too large." : "A JSON request body is required.",
        status: tooLarge ? 413 : 422,
        requestId,
      })
    }

    // 4–7. Router lifecycle: validate → capability/operation → scope →
    //      resolve → execute → normalize.
    const idempotencyKey = idempotencyKeyFrom(req)
    const response = await aiContext.run({ signal: req.signal }, () =>
      routeRuntimeRequest(auth, body, requestId, idempotencyKey),
    )

    return ok(response, { headers: requestIdHeaders(requestId) })
  } catch (e) {
    // Router-level failures map onto the Phase 2 runtime taxonomy, then flow
    // through the existing error envelope — no second response system.
    const mapped = runtimeFailureFor(e, requestId, body)
    if (mapped) return mapped
    const response = handleRouteError("api.runtime.v1", e)
    response.headers.set("x-request-id", requestId)
    return response
  } finally {
    if (slot) releaseRuntimeSlot()
  }
}

export async function GET() {
  // Registry metadata + deployment availability — not a promise of a
  // per-request outcome; adapters still own the final availability decision.
  // Availability carries provider names and missing env-var NAMES only.
  return ok({ capabilities: listCapabilities(), availability: capabilityAvailability() })
}
