import { describe, expect, it } from "vitest"
import { AppError } from "@/lib/errors"
import { COFOUNDER_MODEL_TIERS } from "./models"
import { validateTierInput } from "./model-catalog"

const valid = {
  name: "Breeze",
  strength: "The quickest free engine.",
  modelId: "nvidia/nemotron-3.5-lightning:free",
  creditsPerMessage: 0,
}

describe("validateTierInput", () => {
  it("accepts every built-in engine id, including :free variants", () => {
    for (const tier of COFOUNDER_MODEL_TIERS) {
      expect(() =>
        validateTierInput({
          name: tier.name,
          strength: tier.strength,
          modelId: tier.modelId,
          creditsPerMessage: tier.creditsPerMessage,
        }),
      ).not.toThrow()
    }
  })

  it("trims fields and rounds the credit cost", () => {
    expect(
      validateTierInput({ ...valid, name: "  Nova  ", modelId: " openai/gpt-5.2:nitro ", creditsPerMessage: 2.6 }),
    ).toEqual({ name: "Nova", strength: valid.strength, modelId: "openai/gpt-5.2:nitro", creditsPerMessage: 3 })
  })

  it("rejects a model id with spaces as a 422 AppError", () => {
    try {
      validateTierInput({ ...valid, modelId: "openai/gpt 5.2" })
      throw new Error("expected validateTierInput to throw")
    } catch (e) {
      expect(e).toBeInstanceOf(AppError)
      expect((e as AppError).status).toBe(422)
      expect((e as AppError).code).toBe("VALIDATION")
    }
  })

  it("rejects an empty name and an out-of-range credit cost", () => {
    expect(() => validateTierInput({ ...valid, name: "   " })).toThrow(AppError)
    expect(() => validateTierInput({ ...valid, creditsPerMessage: 10001 })).toThrow(AppError)
  })
})
