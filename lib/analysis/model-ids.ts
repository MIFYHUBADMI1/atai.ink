/**
 * OpenRouter model ids that no longer exist, mapped to the model that should
 * be used instead.
 *
 * A deployment can keep a retired id in `OPENROUTER_MODEL`, in an admin-edited
 * engine tier, or in a seeded catalog row long after OpenRouter removes it.
 * Without this map every analysis that uses that id fails at the provider,
 * which surfaces as "retry" failing forever. The ids below were checked
 * against the live OpenRouter catalog; add a row here when a provider retires
 * a model we ship, and keep the replacement on the same tier (free stays free).
 *
 * This module is deliberately isomorphic: the client-side engine picker shows
 * the resolved id, and the server routes the call through it.
 */
export const RETIRED_MODEL_REPLACEMENTS: Record<string, string> = {
  "nvidia/llama-3.1-nemotron-70b-instruct:free": "nvidia/nemotron-3.5-lightning:free",
  "nvidia/llama-3.1-nemotron-70b-instruct": "nvidia/nemotron-3.5-lightning:free",
  "poolside/laguna-s-2.1:free": "google/gemma-4-31b-it:free",
  "cohere/north-mini-code:free": "z-ai/glm-5.3:free",
  "google/gemini-2.5-flash": "google/gemini-3.5-flash",
  "baidu/ernie-5.5-flash-preview:free": "nvidia/nemotron-3.5-lightning:free",
}

/** Resolve a stored or configured model id to one OpenRouter still serves. */
export function resolveModelId(id: string): string {
  return RETIRED_MODEL_REPLACEMENTS[id] ?? id
}

/** Last-resort engine for a stage that cannot return usable JSON. It is free,
 * fast, and distinct from the default planning engine, so a failure there is
 * a real signal rather than the same model failing twice. */
export const DEFAULT_FALLBACK_MODEL_ID = "nvidia/nemotron-3.5-lightning:free"
