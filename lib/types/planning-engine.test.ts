import { describe, expect, it } from "vitest"
import { planCostForEngine } from "./planning-engine"

describe("planCostForEngine", () => {
  it("leaves the base plan price alone on a free engine", () => {
    expect(planCostForEngine(500, { creditsPerMessage: 0 })).toBe(500)
    expect(planCostForEngine(200, { creditsPerMessage: 0 })).toBe(200)
  })

  it("multiplies the base plan price by a paid engine's per-message cost", () => {
    expect(planCostForEngine(500, { creditsPerMessage: 2 })).toBe(1_000)
    expect(planCostForEngine(200, { creditsPerMessage: 2 })).toBe(400)
    expect(planCostForEngine(200, { creditsPerMessage: 5 })).toBe(1_000)
  })

  it("uses the base price when no engine is resolved", () => {
    expect(planCostForEngine(500, undefined)).toBe(500)
  })
})
