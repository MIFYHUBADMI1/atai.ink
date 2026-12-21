import { describe, expect, it } from "vitest"
import {
  isRuntimeIntegrationsGrounded,
  RUNTIME_AWARENESS_BLOCK,
  RUNTIME_CAPABILITY_CONFIG_BLOCK,
} from "@/lib/analysis/runtime-capabilities"

describe("RUNTIME_AWARENESS_BLOCK", () => {
  it("tells the co-founder the real SDK, key, and runtime origin", () => {
    expect(RUNTIME_AWARENESS_BLOCK).toContain("@atai-group/sdk")
    expect(RUNTIME_AWARENESS_BLOCK).toContain("ATAI_API_KEY")
    expect(RUNTIME_AWARENESS_BLOCK).toContain("https://atai.ink")
    expect(RUNTIME_AWARENESS_BLOCK).toContain("/api/runtime/v1")
    expect(RUNTIME_AWARENESS_BLOCK).toContain("HOW TO CALL ATAI")
    expect(RUNTIME_AWARENESS_BLOCK).toContain("Do not hardcode api.openai.com")
  })

  it("names the invented methods a plan must not call", () => {
    expect(RUNTIME_AWARENESS_BLOCK).toContain("atai.ai.generate")
    expect(RUNTIME_AWARENESS_BLOCK).toContain("atai.analytics.getMetrics")
    expect(RUNTIME_AWARENESS_BLOCK).toContain("atai.payments.process")
    expect(RUNTIME_AWARENESS_BLOCK).toContain("atai.payments.payout")
    expect(RUNTIME_AWARENESS_BLOCK).toContain("atai.rewards")
  })
})

describe("RUNTIME_CAPABILITY_CONFIG_BLOCK", () => {
  it("requires a real catalog product id for checkout", () => {
    expect(RUNTIME_CAPABILITY_CONFIG_BLOCK).toContain("real catalog product id")
    expect(RUNTIME_CAPABILITY_CONFIG_BLOCK).toContain("placeholder fails 422")
  })

  it("tells the builder which copy model produces clean output", () => {
    expect(RUNTIME_CAPABILITY_CONFIG_BLOCK).toContain("openai/gpt-4o-mini")
  })
})

describe("isRuntimeIntegrationsGrounded", () => {
  it("rejects generic infrastructure lists", () => {
    expect(
      isRuntimeIntegrationsGrounded(
        "Data Storage: persists user accounts.\nFile Storage: upload attachments.\nThird-party API Integration: stock quotes.\nAI Model Inference: answers queries.",
      ),
    ).toBe(false)
  })

  it("accepts the Atai SDK contract plus a catalog capability", () => {
    expect(
      isRuntimeIntegrationsGrounded(
        "The app uses @atai-group/sdk with ATAI_API_KEY against /api/runtime/v1. ai.text (atai.ai.chat) answers founder questions in the workspace.",
      ),
    ).toBe(true)
  })
})
