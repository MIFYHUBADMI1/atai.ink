import { describe, expect, it } from "vitest"
import {
  COFOUNDER_MODEL_TIERS,
  filterCofounderTiersForPlan,
} from "./models"

describe("plan-aware co-founder engine catalog", () => {
  it("limits a limited plan to free engines", () => {
    const tiers = filterCofounderTiersForPlan(COFOUNDER_MODEL_TIERS, "limited")
    expect(tiers.length).toBeGreaterThan(0)
    expect(tiers.every((tier) => tier.creditsPerMessage === 0)).toBe(true)
  })

  it("lets core use low-cost engines but not advanced ones", () => {
    const tiers = filterCofounderTiersForPlan(COFOUNDER_MODEL_TIERS, "core")
    expect(tiers.some((tier) => tier.creditsPerMessage === 3)).toBe(true)
    expect(tiers.some((tier) => tier.creditsPerMessage === 8)).toBe(false)
  })

  it("lets advanced use deeper engines but not the premium ones", () => {
    const tiers = filterCofounderTiersForPlan(COFOUNDER_MODEL_TIERS, "advanced")
    expect(tiers.some((tier) => tier.creditsPerMessage === 8)).toBe(true)
    expect(tiers.some((tier) => tier.creditsPerMessage === 20)).toBe(false)
  })

  it("lets premium use the full catalog", () => {
    expect(filterCofounderTiersForPlan(COFOUNDER_MODEL_TIERS, "premium")).toHaveLength(
      COFOUNDER_MODEL_TIERS.length,
    )
  })

  it("falls back to free built-in engines instead of promoting a broken catalog", () => {
    const tiers = filterCofounderTiersForPlan(
      COFOUNDER_MODEL_TIERS.map((tier) => ({ ...tier, creditsPerMessage: 99 })),
      "limited",
    )
    expect(tiers.length).toBeGreaterThan(0)
    expect(tiers.every((tier) => tier.creditsPerMessage === 0)).toBe(true)
  })
})
