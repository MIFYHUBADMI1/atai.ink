import { describe, expect, it } from "vitest"
import { requiresPaidCheckout } from "./plan"

const plans = [
  { id: "explorer", priceUSD: 0 },
  { id: "starter", priceUSD: 29 },
  { id: "pro", priceUSD: 99 },
]

describe("requiresPaidCheckout", () => {
  it("requires checkout for a paid plan that is not the active plan", () => {
    expect(requiresPaidCheckout({ selectedPlanId: "starter", activePlanId: "explorer", plans })).toBe(true)
  })

  it("does not require checkout for the active paid plan", () => {
    expect(requiresPaidCheckout({ selectedPlanId: "starter", activePlanId: "starter", plans })).toBe(false)
  })

  it("does not require checkout for the free plan", () => {
    expect(requiresPaidCheckout({ selectedPlanId: "explorer", activePlanId: "pro", plans })).toBe(false)
  })

  it("treats a missing selection as Explorer", () => {
    expect(requiresPaidCheckout({ activePlanId: "pro", plans })).toBe(false)
  })

  it("does not treat an unresolved paid selection as free", () => {
    expect(requiresPaidCheckout({ selectedPlanId: "unknown", activePlanId: "explorer", plans })).toBe(true)
  })
})
