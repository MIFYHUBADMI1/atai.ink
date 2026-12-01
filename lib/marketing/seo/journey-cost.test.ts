import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  businessJourneyCost: vi.fn(),
  getSeoAuditAffordability: vi.fn(),
}))

vi.mock("server-only", () => ({}))
vi.mock("@/lib/existing-business/intake", () => ({
  businessJourneyCost: mocks.businessJourneyCost,
  buildIntakeRecord: vi.fn(() => ({})),
}))
vi.mock("./credits", () => ({ getSeoAuditAffordability: mocks.getSeoAuditAffordability }))

import { getSeoJourneyAffordability } from "./journey-cost"

describe("getSeoJourneyAffordability", () => {
  beforeEach(() => {
    mocks.businessJourneyCost.mockResolvedValue({
      readCost: 40,
      assessmentCost: 60,
      engineCost: 0,
      required: 100,
    })
    mocks.getSeoAuditAffordability.mockResolvedValue({
      cost: 1_500,
      crawlCost: 900,
      analysisCost: 600,
      available: 2_000,
      affordable: true,
    })
  })

  it("quotes the whole 1,600-credit process and every step", async () => {
    const quote = await getSeoJourneyAffordability("u1", { id: "p1", userId: "u1" } as never)

    expect(quote.required).toBe(1_600)
    expect(quote.shortfall).toBe(0)
    expect(quote.steps).toEqual({
      readingCost: 40,
      assessmentCost: 60,
      engineCost: 0,
      crawlCost: 900,
      analysisCost: 600,
    })
    expect(mocks.businessJourneyCost).toHaveBeenCalledWith(
      expect.objectContaining({ id: "p1" }),
      expect.anything(),
      "u1",
      { reassessment: true },
    )
  })

  it("reports the exact gap before the first step runs", async () => {
    mocks.getSeoAuditAffordability.mockResolvedValue({
      cost: 1_500,
      crawlCost: 900,
      analysisCost: 600,
      available: 500,
      affordable: false,
    })

    const quote = await getSeoJourneyAffordability("u1", { id: "p1", userId: "u1" } as never)
    expect(quote.required).toBe(1_600)
    expect(quote.shortfall).toBe(1_100)
  })
})
