import { describe, expect, it } from "vitest"
import { DEFAULT_FALLBACK_MODEL_ID, RETIRED_MODEL_REPLACEMENTS, resolveModelId } from "./model-ids"

describe("resolveModelId", () => {
  it("replaces a retired id with the model we ship instead", () => {
    expect(resolveModelId("google/gemini-2.5-flash")).toBe("google/gemini-3.5-flash")
    expect(resolveModelId("nvidia/llama-3.1-nemotron-70b-instruct:free")).toBe(
      "nvidia/nemotron-3.5-lightning:free",
    )
  })

  it("leaves a current id untouched", () => {
    expect(resolveModelId("openai/gpt-5.2")).toBe("openai/gpt-5.2")
    expect(resolveModelId("openrouter/auto")).toBe("openrouter/auto")
  })

  it("never maps the fallback to itself through a retired entry", () => {
    expect(RETIRED_MODEL_REPLACEMENTS[DEFAULT_FALLBACK_MODEL_ID]).toBeUndefined()
  })
})
