import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))

import { toElevenLabsRequest } from "./mapper"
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

describe("ai.speak input", () => {
  it("reports missing voice configuration as unavailable, not invalid input", () => {
    expect(() => toElevenLabsRequest({ text: "Hello" }, request)).toThrowError(ProviderExecutionError)

    try {
      toElevenLabsRequest({ text: "Hello" }, request)
    } catch (error) {
      const providerError = error as ProviderExecutionError
      expect(providerError.category).toBe("provider_unavailable")
      expect(providerError.message).toBe("This capability is not configured on this deployment.")
    }
  })

  it("still rejects a malformed body as caller input", () => {
    try {
      toElevenLabsRequest({ text: "" }, request)
    } catch (error) {
      expect((error as ProviderExecutionError).category).toBe("unsupported_operation")
    }
  })
})
