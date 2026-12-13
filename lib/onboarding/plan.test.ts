import { describe, expect, it } from "vitest"
import { confirmedPlanFor, requiresPaidCheckout, selectablePlans } from "./plan"

const plans = [
  { id: "explorer", priceUSD: 0 },
  { id: "starter", priceUSD: 29 },
  { id: "pro", priceUSD: 99 },
]

describe("confirmedPlanFor", () => {
  const base = { requiresCheckout: false, ready: true, catalogUnavailable: false }

  it("does not confirm a plan before the founder picks one", () => {
    expect(confirmedPlanFor(base)).toBeNull()
  })

  it("confirms a free plan without checkout", () => {
    expect(confirmedPlanFor({ ...base, selectedPlanId: "explorer" })).toBe("explorer")
  })

  it("does not confirm a paid plan until checkout completes", () => {
    expect(confirmedPlanFor({ ...base, selectedPlanId: "starter", requiresCheckout: true })).toBeNull()
  })

  it("confirms a paid plan once the account is on it", () => {
    expect(confirmedPlanFor({ ...base, selectedPlanId: "starter" })).toBe("starter")
  })

  it("confirms no plan when the catalog is unavailable", () => {
    const unavailable = { ...base, catalogUnavailable: true }
    expect(confirmedPlanFor({ ...unavailable, selectedPlanId: "explorer" })).toBeNull()
    expect(confirmedPlanFor({ ...unavailable, selectedPlanId: "starter" })).toBeNull()
  })
})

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

  it("treats a missing selection as no plan", () => {
    expect(requiresPaidCheckout({ activePlanId: "pro", plans })).toBe(false)
  })

  it("does not treat an unresolved paid selection as free", () => {
    expect(requiresPaidCheckout({ selectedPlanId: "unknown", activePlanId: "explorer", plans })).toBe(true)
  })

  it("keeps sales-led plans out of the self-serve onboarding choice", () => {
    const custom = { id: "enterprise", priceUSD: 0, custom: true, purchaseState: "contact" }
    expect(selectablePlans([...plans, custom])).toEqual(plans)
  })

  it("keeps archived plans out of the self-serve onboarding choice", () => {
    const archived = { id: "legacy", priceUSD: 19, sellable: false }
    expect(selectablePlans([...plans, archived])).toEqual(plans)
  })
})
