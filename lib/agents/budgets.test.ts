import { describe, expect, it } from "vitest"

import { billableCredits } from "./budgets"

describe("billableCredits", () => {
  it("counts queued, running and completed runs", () => {
    expect(
      billableCredits([
        { status: "queued", creditsCharged: 250 },
        { status: "running", creditsCharged: 250 },
        { status: "completed", creditsCharged: 250 },
      ]),
    ).toBe(750)
  })

  it("does not count a refunded failure or cancellation", () => {
    expect(
      billableCredits([
        { status: "completed", creditsCharged: 250 },
        { status: "failed", creditsCharged: 250 },
        { status: "cancelled", creditsCharged: 250 },
      ]),
    ).toBe(250)
  })

  it("falls back to the recorded charge when creditsCharged is absent", () => {
    expect(
      billableCredits([
        { status: "completed", charge: { subscriptionConsumed: 100, permanentConsumed: 150 } },
        { status: "completed", creditsCharged: 250 },
      ]),
    ).toBe(500)
  })
})
