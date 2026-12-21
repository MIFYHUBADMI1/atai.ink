import "server-only"
import { ProviderNotConfiguredError } from "../shared/errors"
import { boundedTimeoutMs } from "../shared/http"

/**
 * Atai Runtime — ElevenLabs adapter configuration (server-only).
 *
 * ONE controlled access point for the ElevenLabs credential (mirrors the
 * OpenRouter config pattern, Phase 10 §9/§49). The secret is read lazily at
 * call time and never appears in RuntimeAuthContext, RuntimeRequest,
 * RuntimeResponse, logs, or database documents.
 *
 * @module lib/runtime/router/adapters/elevenlabs/config
 */

/** Official ElevenLabs API root. Override only for tests (trusted server env). */
export const ELEVENLABS_API_BASE = "https://api.elevenlabs.io"

export const DEFAULT_ELEVENLABS_TIMEOUT_MS = 60_000

export function getElevenLabsBaseUrl(): string {
  return process.env.ELEVENLABS_BASE_URL || ELEVENLABS_API_BASE
}

/** The server-side ElevenLabs credential (missing → provider config problem). */
export function getElevenLabsApiKey(): string {
  const key = process.env.ELEVENLABS_API_KEY
  if (!key) throw new ProviderNotConfiguredError("elevenlabs")
  return key
}

export function isElevenLabsConfigured(): boolean {
  return Boolean(process.env.ELEVENLABS_API_KEY)
}

export function getElevenLabsTimeoutMs(): number {
  return boundedTimeoutMs(process.env.ELEVENLABS_TIMEOUT_MS, DEFAULT_ELEVENLABS_TIMEOUT_MS)
}

/**
 * Rachel, one of ElevenLabs' long-standing public voices. A default is
 * required because the SDK's documented `{ text }` call carries no voice;
 * the env var overrides it for a deployment that wants a different voice.
 */
export const DEFAULT_ELEVENLABS_VOICE_ID = "21m00Tcm4TlvDq8ikWAM"
export const DEFAULT_ELEVENLABS_MODEL = "eleven_multilingual_v2"

const VOICE_ID_PATTERN = /^[A-Za-z0-9]{10,40}$/
const ALLOWED_MODELS = new Set(["eleven_multilingual_v2", "eleven_flash_v2_5", "eleven_turbo_v2_5"])

/**
 * Server-configured default voice (callers may override per request). An
 * invalid env value falls back to the documented default instead of turning
 * every `{ text }` call into "not configured".
 */
export function getElevenLabsDefaultVoiceId(): string {
  const configured = process.env.ELEVENLABS_DEFAULT_VOICE_ID
  return configured && VOICE_ID_PATTERN.test(configured) ? configured : DEFAULT_ELEVENLABS_VOICE_ID
}

/** Server-configured default model (callers may override per request). */
export function getElevenLabsDefaultModel(): string {
  const configured = process.env.ELEVENLABS_DEFAULT_MODEL
  return configured && ALLOWED_MODELS.has(configured) ? configured : DEFAULT_ELEVENLABS_MODEL
}

/** Headers for an ElevenLabs API request: provider credential only. */
export function elevenLabsHeaders(): Record<string, string> {
  return {
    "xi-api-key": getElevenLabsApiKey(),
    "content-type": "application/json",
    accept: "audio/mpeg",
  }
}
