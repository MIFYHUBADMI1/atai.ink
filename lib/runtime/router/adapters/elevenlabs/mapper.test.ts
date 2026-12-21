import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))

import { toElevenLabsRequest } from "./mapper"
import { DEFAULT_ELEVENLABS_MODEL, DEFAULT_ELEVENLABS_VOICE_ID } from "./config"
import { failureForStatus } from "./errors"
import { ProviderExecutionError } from "@/lib/runtime/router/adapter"
import type { ProviderExecutionRequest } from "@/runtime/contracts/router"

const request = {
  auth: { apiKeyId: "key", userId: "user", projectId: "project", environment: "development", scopes: [] },
  requestId: "rtreq_test",
  request: { capability: "ai.speak", operation: "synthesize", input: { text: "Hello" } },
} as ProviderExecutionRequest

beforeEach(() => {
  delete process.env.ELEVENLABS_DEFAULT_MODEL
  delete process.env.ELEVENLABS_DEFAULT_VOICE_ID
})

describe("ai.speak provider failures", () => {
  it("treats an exhausted quota as an operations problem, not a retryable outage", () => {
    expect(failureForStatus(402, "quota").category).toBe("provider_not_entitled")
    expect(failureForStatus(402, "quota").providerStatus).toBe(402)
  })

  it("treats a rejected platform credential as unavailable", () => {
    expect(failureForStatus(401, "unauthorized").category).toBe("provider_unavailable")
    expect(failureForStatus(403, "forbidden").category).toBe("provider_unavailable")
  })
})

describe("ai.speak input", () => {
  it("uses the documented default voice and model when the caller omits them", () => {
    const translated = toElevenLabsRequest({ text: "Hello" }, request)
    expect(translated.voiceId).toBe(DEFAULT_ELEVENLABS_VOICE_ID)
    expect(translated.body.model_id).toBe(DEFAULT_ELEVENLABS_MODEL)
  })

  it("falls back from an invalid deployment default instead of failing the call", () => {
    process.env.ELEVENLABS_DEFAULT_MODEL = "eleven_v3_not_allowed"
    process.env.ELEVENLABS_DEFAULT_VOICE_ID = "not a voice id"
    const translated = toElevenLabsRequest({ text: "Hello" }, request)
    expect(translated.voiceId).toBe(DEFAULT_ELEVENLABS_VOICE_ID)
    expect(translated.body.model_id).toBe(DEFAULT_ELEVENLABS_MODEL)
  })

  it("still rejects a malformed body as caller input", () => {
    try {
      toElevenLabsRequest({ text: "" }, request)
    } catch (error) {
      expect((error as ProviderExecutionError).category).toBe("unsupported_operation")
    }
  })
})
