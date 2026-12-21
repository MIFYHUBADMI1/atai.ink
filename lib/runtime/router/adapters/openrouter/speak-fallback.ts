import "server-only"
import { logger } from "@/lib/logging/logger"
import type { ProviderExecutionRequest, ProviderExecutionResponse } from "@/runtime/contracts/router"
import type { RuntimeProviderAdapter } from "@/lib/runtime/router/adapter"
import { ProviderExecutionError } from "@/lib/runtime/router/adapter"
import { executeOpenRouterSpeech } from "./client"
import { toOpenRouterSpeechRequest } from "./multimodal"
import { SynthesizeInputSchema, type SynthesizeResultData } from "../elevenlabs/mapper"

/**
 * Atai Runtime — OpenRouter speech fallback for `ai.speak`.
 *
 * ElevenLabs is the primary voice provider. When its platform quota or
 * credential is unavailable, a caller that did not pin a voice can still get
 * audio from OpenRouter's TTS route. A pinned `voiceId` or `model` is never
 * silently swapped: those ids belong to ElevenLabs, so the original
 * provider failure is preserved instead.
 *
 * @module lib/runtime/router/adapters/openrouter/speak-fallback
 */

class OpenRouterSpeechFallbackAdapter implements RuntimeProviderAdapter {
  readonly provider = "openrouter"

  supports(capability: string, operation: string): boolean {
    return capability === "ai.speak" && operation === "synthesize"
  }

  async execute(request: ProviderExecutionRequest): Promise<ProviderExecutionResponse<SynthesizeResultData>> {
    const parsed = SynthesizeInputSchema.safeParse(request.request.input)
    if (!parsed.success) {
      throw new ProviderExecutionError(
        "unsupported_operation",
        "The request body is invalid for this capability.",
        `synthesize input validation failed: ${parsed.error.issues[0]?.message ?? "unknown"}`,
      )
    }

    if (parsed.data.voiceId !== undefined || parsed.data.model !== undefined) {
      throw new ProviderExecutionError(
        "provider_not_entitled",
        "The voice provider is temporarily unavailable. Retry without a voiceId or model to use the platform voice.",
        "ElevenLabs failed and the caller pinned an ElevenLabs voice/model",
      )
    }

    const body = toOpenRouterSpeechRequest({ input: parsed.data.text })
    const { bytes, contentType, generationId } = await executeOpenRouterSpeech(body)
    if (bytes.byteLength === 0) {
      throw new ProviderExecutionError("provider_error", "The voice provider returned an error.", "empty audio payload")
    }

    const characters = parsed.data.text.length
    logger.info("runtime.openrouter.speech", "voice fallback complete", {
      requestId: request.requestId,
      model: body.model,
      characters,
      audioBytes: bytes.byteLength,
      contentType,
      generationId,
    })

    return {
      provider: "openrouter",
      data: {
        audioBase64: Buffer.from(bytes).toString("base64"),
        mimeType: "audio/mpeg",
        voiceId: body.voice ?? "default",
        modelId: body.model,
        characters,
      },
      usage: { inputTokens: 0, outputTokens: 0, metadata: { characters } },
    }
  }
}

export const openRouterSpeechFallbackAdapter = new OpenRouterSpeechFallbackAdapter()
