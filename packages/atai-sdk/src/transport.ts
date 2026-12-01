/**
 * Atai SDK — internal HTTP transport.
 *
 * The single place where SDK ↔ Runtime API communication is implemented:
 * URL construction, headers, authorization, JSON serialization/parsing,
 * status handling, request-ID propagation, timeout/cancellation, retry and
 * normalized errors. Capability methods never duplicate this logic.
 *
 * SECURITY INVARIANTS (verified by tests):
 *   - the ONLY network destination is the configured Atai Runtime origin,
 *   - `Authorization` is set exclusively from client configuration and can
 *     never be overridden by request parameters,
 *   - the API key never appears in any thrown error or log line.
 *
 * @module transport
 */

import { buildUrl, type ResolvedConfig } from "./config.js"
import { AtaiError, isRetryable } from "./errors.js"
import { SDK_VERSION } from "./version.js"
import type { AtaiRequestOptions, RuntimeEnvelopeResult } from "./types.js"

/** Default per-request timeout in milliseconds (0 disables the timeout). */
export const DEFAULT_TIMEOUT_MS = 60_000

/** Hard cap on retry attempts; configuration validation enforces the same. */
const MAX_RETRY_ATTEMPTS = 5

interface ExecuteArgs<Body> {
  /** Path under the runtime API version path, e.g. "" or "/health". */
  path: string
  method: "GET" | "POST"
  /** JSON-serializable request body (POST only). */
  body?: Body
  /** Per-call options. */
  options?: AtaiRequestOptions
}

interface RequestContext {
  capability?: string
  operation?: string
}

/**
 * Perform one runtime API call and return the parsed runtime envelope.
 * Throws AtaiError for every failure mode (HTTP, transport, parse).
 *
 * Retries are opt-in through `config.retry.attempts`. Only GET requests and
 * calls that carry an idempotency key are retried automatically, because a
 * blind retry of `analytics.track` could double-count events.
 */
export async function execute<Body, T>(
  config: ResolvedConfig,
  args: ExecuteArgs<Body>,
): Promise<{ envelope: Extract<RuntimeEnvelopeResult<T>, { ok: true }>; requestId?: string }> {
  const attempts = Math.min(Math.max(config.retry?.attempts ?? 0, 0), MAX_RETRY_ATTEMPTS)
  const retryable = args.method === "GET" || Boolean(args.options?.idempotencyKey)

  let lastError: unknown
  for (let attempt = 0; attempt <= attempts; attempt++) {
    try {
      return await executeOnce<Body, T>(config, args)
    } catch (e) {
      lastError = e
      if (attempt >= attempts || !retryable || !isRetryable(e)) break
      await sleep(retryDelayMs(e, config.retry, attempt))
    }
  }
  throw lastError
}

async function executeOnce<Body, T>(
  config: ResolvedConfig,
  args: ExecuteArgs<Body>,
): Promise<{ envelope: Extract<RuntimeEnvelopeResult<T>, { ok: true }>; requestId?: string }> {
  const { path, method, body, options } = args

  // ── Timeout/cancellation wiring ──────────────────────────────────────────
  const timeoutMs = options?.timeoutMs ?? config.timeoutMs ?? DEFAULT_TIMEOUT_MS
  let timeoutId: ReturnType<typeof setTimeout> | undefined
  let timedOut = false

  const externalSignal = options?.signal
  if (externalSignal?.aborted) {
    throw new AtaiError("atai_aborted", "The request was aborted before it was sent.")
  }

  const controller = new AbortController()
  if (timeoutMs > 0) {
    timeoutId = setTimeout(() => {
      timedOut = true
      controller.abort()
    }, timeoutMs)
  }
  const onExternalAbort = () => controller.abort()
  if (externalSignal && typeof externalSignal.addEventListener === "function") {
    externalSignal.addEventListener("abort", onExternalAbort, { once: true })
  }

  const url = buildUrl(config, path)
  const rawBody = body as unknown as Record<string, unknown> | undefined
  const context: RequestContext = {
    capability: typeof rawBody?.capability === "string" ? rawBody.capability : undefined,
    operation: typeof rawBody?.operation === "string" ? rawBody.operation : undefined,
  }

  try {
    const headers: Record<string, string> = {
      accept: "application/json",
      // The credential is applied here and nowhere else. Request parameters
      // carry no headers at all, so it can never be overridden.
      authorization: `Bearer ${config.apiKey}`,
      "x-atai-sdk-version": SDK_VERSION,
    }
    if (method === "POST" && body !== undefined) {
      headers["content-type"] = "application/json"
    }
    if (options?.idempotencyKey) {
      headers["idempotency-key"] = options.idempotencyKey
    }

    const response = await (config.fetch ?? fetch)(url, {
      method,
      headers,
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      signal: controller.signal,
    })

    return await handleResponse<T>(response, path, context)
  } catch (e) {
    // Distinguish abort/timeout from genuine network failures so callers get
    // accurate, actionable errors — cancellation must never masquerade as a
    // provider or network problem.
    if (timedOut) {
      throw new AtaiError("atai_timeout", `The request to the Atai Runtime API timed out after ${timeoutMs}ms.`, {
        ...context,
      })
    }
    if (isAbortError(e)) {
      throw new AtaiError("atai_aborted", "The request was aborted.", { ...context })
    }
    if (e instanceof AtaiError) throw e
    throw new AtaiError("atai_network_error", "Could not reach the Atai Runtime API.", { ...context, cause: e })
  } finally {
    if (timeoutId !== undefined) clearTimeout(timeoutId)
    if (externalSignal && typeof externalSignal.removeEventListener === "function") {
      externalSignal.removeEventListener("abort", onExternalAbort)
    }
  }
}

/** True when the thrown value is a fetch AbortError (any environment naming). */
function isAbortError(e: unknown): boolean {
  return e instanceof Error && (e.name === "AbortError" || e.name === "TimeoutError")
}

/**
 * Read, parse, and classify one HTTP response into the normalized SDK
 * result/error model.
 */
async function handleResponse<T>(
  response: Response,
  path: string,
  context: RequestContext,
): Promise<{ envelope: Extract<RuntimeEnvelopeResult<T>, { ok: true }>; requestId?: string }> {
  const headerRequestId = response.headers.get("x-request-id") ?? undefined
  const status = response.status

  // Read the body as text first so malformed JSON can be reported as a
  // controlled SDK error instead of an opaque parse exception.
  const rawText = await response.text().catch(() => null)

  // Safe retry metadata for 429 (Retry-After seconds or HTTP-date).
  const retryAfterMs = status === 429 ? parseRetryAfterMs(response.headers.get("retry-after")) : undefined

  if (!response.ok) {
    throw httpErrorFromResponse(status, rawText, headerRequestId, retryAfterMs, context)
  }

  let parsed: unknown
  try {
    parsed = rawText === null ? null : JSON.parse(rawText)
  } catch {
    throw new AtaiError("atai_invalid_response", "The Atai Runtime API returned malformed JSON.", {
      status,
      requestId: headerRequestId,
      ...context,
    })
  }

  const envelope = normalizeSuccessEnvelope<T>(parsed, path)
  if (envelope === null) {
    throw new AtaiError(
      "atai_invalid_response",
      `The Atai Runtime API returned an unexpected response shape for ${path || "/"}.`,
      { status, requestId: headerRequestId, ...context },
    )
  }
  return { envelope, requestId: envelope.data.requestId ?? headerRequestId }
}

/**
 * The runtime uses two success shapes:
 *   - invocation routes: `{ ok, data: { requestId, capability, operation, data } }`
 *   - health:            `{ ok, data: { status, requestId, identity, key, lifecycle } }`
 * Normalize the health shape into the invocation envelope so capability code
 * sees one contract.
 */
function normalizeSuccessEnvelope<T>(
  parsed: unknown,
  path: string,
): Extract<RuntimeEnvelopeResult<T>, { ok: true }> | null {
  if (typeof parsed !== "object" || parsed === null) return null
  const obj = parsed as Record<string, unknown>
  if (obj.ok !== true) return null
  const data = obj.data as Record<string, unknown> | undefined
  if (typeof data !== "object" || data === null) return null

  if (path === "/health") {
    const looksLikeHealth =
      typeof data.requestId === "string" &&
      typeof data.status === "string" &&
      typeof data.identity === "object" &&
      data.identity !== null
    if (looksLikeHealth) {
      return {
        ok: true,
        data: {
          requestId: data.requestId as string,
          capability: "health",
          operation: "check",
          data: data as T,
        },
      }
    }
  }

  if (
    typeof data.requestId === "string" &&
    typeof data.capability === "string" &&
    typeof data.operation === "string" &&
    "data" in data
  ) {
    return parsed as Extract<RuntimeEnvelopeResult<T>, { ok: true }>
  }
  return null
}

/**
 * Build the normalized AtaiError for a non-2xx response. The runtime error
 * envelope is `{ ok: false, error: { code, message }, requestId? }`; anything
 * else is reported with safe generic messaging while preserving status and
 * whichever request id is available.
 */
function httpErrorFromResponse(
  status: number,
  rawText: string | null,
  headerRequestId?: string,
  retryAfterMs?: number,
  context: RequestContext = {},
): AtaiError {
  let code: string | undefined
  let message: string | undefined
  let bodyRequestId: string | undefined

  if (rawText !== null) {
    try {
      const parsed: unknown = JSON.parse(rawText)
      if (isErrorEnvelope(parsed)) {
        code = parsed.error.code
        message = parsed.error.message
        bodyRequestId = parsed.requestId
      }
    } catch {
      // Non-JSON error body — fall through to generic messaging below.
    }
  }

  if (message === undefined) {
    message = FALLBACK_MESSAGES[status] ?? `The Atai Runtime API returned HTTP ${status}.`
  }

  return new AtaiError(code ?? "atai_invalid_response", message, {
    status,
    requestId: bodyRequestId ?? headerRequestId,
    ...context,
    ...(retryAfterMs !== undefined ? { retry: { afterMs: retryAfterMs } } : {}),
  })
}

/** Generic, safe fallback messages per HTTP status family. */
const FALLBACK_MESSAGES: Record<number, string> = {
  400: "The request was rejected as invalid.",
  401: "Authentication failed. Check that your Atai API key is valid and active.",
  402: "The account backing this API key has insufficient credits.",
  403: "This API key is not allowed to perform this action.",
  404: "The requested capability or operation was not found.",
  409: "The request conflicts with the current state.",
  422: "The request body is invalid for this capability.",
  429: "Too many requests. Please retry later.",
  500: "The Atai Runtime API encountered an internal error.",
  501: "This capability is not available yet.",
  502: "The upstream provider returned an error.",
  503: "The Atai Runtime API is temporarily unavailable.",
  504: "The upstream provider timed out.",
}

/** Parse a Retry-After header (seconds or HTTP-date) into milliseconds. */
function parseRetryAfterMs(value: string | null): number | undefined {
  if (value === null) return undefined
  const seconds = Number(value)
  if (Number.isFinite(seconds) && seconds >= 0) return Math.round(seconds * 1000)
  const date = Date.parse(value)
  if (!Number.isNaN(date)) return Math.max(0, date - Date.now())
  return undefined
}

function retryDelayMs(error: unknown, retry: ResolvedConfig["retry"], attempt: number): number {
  const base = retry?.baseDelayMs ?? 250
  const max = retry?.maxDelayMs ?? 4_000
  if (error instanceof AtaiError && error.retry?.afterMs !== undefined) {
    return Math.min(max, error.retry.afterMs)
  }
  const exponential = Math.min(max, base * 2 ** attempt)
  if (retry?.jitter === false) return exponential
  return Math.round(Math.random() * exponential)
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function isErrorEnvelope(
  parsed: unknown,
): parsed is { ok: false; error: { code: string; message: string }; requestId?: string } {
  if (typeof parsed !== "object" || parsed === null) return false
  const obj = parsed as Record<string, unknown>
  if (obj.ok !== false) return false
  const error = obj.error as Record<string, unknown> | undefined
  return typeof error?.code === "string" && typeof error?.message === "string"
}
