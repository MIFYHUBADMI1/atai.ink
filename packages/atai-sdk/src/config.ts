/**
 * Atai SDK — configuration validation and URL construction.
 *
 * Configuration is validated once, at client construction. Requests can
 * never influence the base URL or the credential (URL security invariant).
 *
 * @module config
 */

import { AtaiError } from "./errors.js"
import type { AtaiConfig, AtaiRetryConfig } from "./types.js"

/**
 * Canonical Atai Runtime API origin. This is the deployment established by
 * the Atai application itself; it is NOT a provider endpoint and never will
 * be. The runtime API lives on the apex domain — no subdomain.
 */
export const DEFAULT_ATAI_BASE_URL = "https://atai.ink"

/**
 * The runtime API version path established by Phase 5. Centralized so a
 * future v2 migration touches exactly one constant.
 */
export const RUNTIME_API_VERSION_PATH = "/api/runtime/v1"

/**
 * Atai runtime keys look like `atai_<environment>_<secret>` — the same
 * shallow shape check the server applies before any database work. This is
 * client-side DX validation only; the server remains authoritative for
 * whether a key is active/authorized.
 */
const API_KEY_SHAPE = /^atai_[a-z]+_[A-Za-z0-9_-]+$/

/**
 * Publishable keys (`atai_<env>_pk_<secret>`) are browser credentials. They
 * are write-only and must never be used to construct the server client.
 */
const PUBLISHABLE_KEY_MARKER = /_pk_/

/** Hosts where plaintext HTTP is allowed (local development only). */
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]", "0.0.0.0"])

/** Default timeout for the health probe; it should never hang for 60s. */
export const DEFAULT_HEALTH_TIMEOUT_MS = 5_000

/** Normalized, immutable configuration used by the transport. */
export interface ResolvedConfig {
  /** Atai Runtime API key (never logged, never serialized). */
  readonly apiKey: string
  /** Base origin without trailing slash, e.g. "https://atai.ink". */
  readonly baseUrl: string
  /** Per-request timeout in milliseconds (0 disables it). */
  readonly timeoutMs?: number
  /** Opt-in retry policy. */
  readonly retry?: AtaiRetryConfig
  /** Injectable fetch implementation. */
  readonly fetch?: typeof fetch
}

function validateRetry(retry: AtaiRetryConfig | undefined): AtaiRetryConfig | undefined {
  if (retry === undefined) return undefined
  if (retry === null || typeof retry !== "object" || Array.isArray(retry)) {
    throw new AtaiError("atai_invalid_config", "retry must be an object.")
  }
  const attempts = retry.attempts ?? 0
  if (!Number.isInteger(attempts) || attempts < 0 || attempts > 5) {
    throw new AtaiError("atai_invalid_config", "retry.attempts must be an integer between 0 and 5.")
  }
  const baseDelayMs = retry.baseDelayMs ?? 250
  if (!Number.isFinite(baseDelayMs) || baseDelayMs < 0) {
    throw new AtaiError("atai_invalid_config", "retry.baseDelayMs must be a non-negative number.")
  }
  const maxDelayMs = retry.maxDelayMs ?? 4_000
  if (!Number.isFinite(maxDelayMs) || maxDelayMs < 0) {
    throw new AtaiError("atai_invalid_config", "retry.maxDelayMs must be a non-negative number.")
  }
  return { attempts, baseDelayMs, maxDelayMs, jitter: retry.jitter ?? true }
}

/** Validate and normalize SDK configuration. Throws AtaiError on bad config. */
export function resolveConfig(config: AtaiConfig): ResolvedConfig {
  if (config === null || typeof config !== "object" || Array.isArray(config)) {
    throw new AtaiError("atai_invalid_config", "Atai client configuration must be an object with an `apiKey` field.")
  }
  const apiKey = config.apiKey
  if (typeof apiKey !== "string" || apiKey.trim().length === 0) {
    throw new AtaiError(
      "atai_missing_api_key",
      "An Atai runtime API key is required. Set ATAI_API_KEY in the server environment and pass it as `new Atai({ apiKey })`.",
    )
  }
  if (PUBLISHABLE_KEY_MARKER.test(apiKey)) {
    throw new AtaiError(
      "atai_publishable_key",
      "This is a publishable key (`_pk_`). It ships in the page and can only record analytics; server reads require the runtime key (`atai_<environment>_<secret>`).",
    )
  }
  if (!API_KEY_SHAPE.test(apiKey)) {
    throw new AtaiError(
      "atai_invalid_api_key",
      "The configured API key does not look like an Atai runtime key (expected `atai_<environment>_<secret>`).",
    )
  }
  const rawBaseUrl = config.baseUrl ?? DEFAULT_ATAI_BASE_URL
  if (typeof rawBaseUrl !== "string" || rawBaseUrl.trim().length === 0) {
    throw new AtaiError("atai_invalid_config", "baseUrl must be a non-empty string when provided.")
  }
  let parsed: URL
  try {
    parsed = new URL(rawBaseUrl)
  } catch {
    throw new AtaiError("atai_invalid_config", "baseUrl must be an absolute URL, e.g. https://atai.ink")
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new AtaiError("atai_invalid_config", "baseUrl must use http: or https:.")
  }
  if (parsed.protocol === "http:" && !LOCAL_HOSTS.has(parsed.hostname.toLowerCase())) {
    throw new AtaiError(
      "atai_insecure_base_url",
      "baseUrl must use https: outside localhost. Sending a runtime key over plaintext HTTP would expose it.",
    )
  }
  const timeoutMs = config.timeoutMs
  if (timeoutMs !== undefined && (!Number.isFinite(timeoutMs) || timeoutMs < 0)) {
    throw new AtaiError("atai_invalid_config", "timeoutMs must be a non-negative number (0 disables the timeout).")
  }
  if (config.fetch !== undefined && typeof config.fetch !== "function") {
    throw new AtaiError("atai_invalid_config", "fetch must be a function when provided.")
  }
  // Strip any path/query/hash and trailing slashes: the base is an origin
  // (plus optional mount path), and URL joining below can never produce a
  // doubled or malicious path.
  const baseUrl = `${parsed.protocol}//${parsed.host}${parsed.pathname.replace(/\/+$/, "")}`
  return {
    apiKey,
    baseUrl,
    ...(timeoutMs !== undefined ? { timeoutMs } : {}),
    ...(config.retry !== undefined ? { retry: validateRetry(config.retry) } : {}),
    ...(config.fetch !== undefined ? { fetch: config.fetch } : {}),
  }
}

/**
 * Join the configured base URL with a runtime API path segment, safely:
 *   resolveConfig(...).baseUrl = "https://atai.ink"
 *   buildUrl(cfg, "/")          -> "https://atai.ink/api/runtime/v1"
 *   buildUrl(cfg, "/health")    -> "https://atai.ink/api/runtime/v1/health"
 * Caller-provided strings can never escape the configured origin because
 * `base` always comes from client configuration, never from a request.
 */
export function buildUrl(config: ResolvedConfig, path: string): string {
  return `${config.baseUrl}${RUNTIME_API_VERSION_PATH}${path}`
}
