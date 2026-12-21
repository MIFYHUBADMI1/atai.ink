import { describe, expect, it, vi, beforeEach } from "vitest"
import { executeOpenRouterSpeech } from "./client"
import { openRouterSpeechFallbackAdapter } from "./speak-fallback"
import { ProviderExecutionError } from "@/lib/runtime/router/adapter"
import type { ProviderExecutionRequest } from "@/runtime/contracts/router"

vi.mock("./client", () => ({ executeOpenRouterSpeech: vi.fn() }))

const execute = vi.mocked(executeOpenRouterSpeech)

function request(input: unknown): ProviderExecutionRequest {
  return {
    auth: {
      apiKeyId: "rkey_test",
      userId: "user_test",
      projectId: "proj_test",
      environment: "development",
      scopes: ["ai.speak"],
    },
    requestId: "rtreq_test",
    request: { capability: "ai.speak", operation: "synthesize", input },
  } as ProviderExecutionRequest
}

beforeEach(() => {
  execute.mockReset()
})

describe("OpenRouter speech fallback", () => {
  it("is registered for ai.speak/synthesize only", () => {
    expect(openRouterSpeechFallbackAdapter.supports("ai.speak", "synthesize")).toBe(true)
    expect(openRouterSpeechFallbackAdapter.supports("ai.speech", "speak")).toBe(false)
  })

  it("returns normalized audio with the platform voice when no voice is pinned", async () => {
    execute.mockResolvedValue({
      bytes: new Uint8Array([1, 2, 3]).buffer,
      contentType: "audio/mpeg",
      generationId: "gen_1",
      latencyMs: 10,
    })

    const result = await openRouterSpeechFallbackAdapter.execute(request({ text: "Hello." }))
    expect(result.data.audioBase64).toBe(Buffer.from([1, 2, 3]).toString("base64"))
    expect(result.data.mimeType).toBe("audio/mpeg")
    expect(result.data.voiceId).toBe("en_paul_neutral")
    expect(result.data.modelId).toBe("mistralai/voxtral-mini-tts-2603")
    expect(result.data.characters).toBe(6)
    expect(execute).toHaveBeenCalledWith(
      expect.objectContaining({ input: "Hello.", voice: "en_paul_neutral", response_format: "mp3" }),
    )
  })

  it("does not silently swap a pinned ElevenLabs voice", async () => {
    await expect(
      openRouterSpeechFallbackAdapter.execute(request({ text: "Hello.", voiceId: "21m00Tcm4TlvDq8ikWAM" })),
    ).rejects.toMatchObject({ category: "provider_not_entitled" })
    expect(execute).not.toHaveBeenCalled()
  })

  it("rejects an empty audio payload", async () => {
    execute.mockResolvedValue({
      bytes: new ArrayBuffer(0),
      contentType: "audio/mpeg",
      generationId: "gen_1",
      latencyMs: 10,
    })
    await expect(openRouterSpeechFallbackAdapter.execute(request({ text: "Hello." }))).rejects.toBeInstanceOf(
      ProviderExecutionError,
    )
  })
})
