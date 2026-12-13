import { describe, expect, it } from "vitest"
import { annualPlanSaving, formatMonthsFree, planCreditSummary } from "./plan-savings"

describe("annualPlanSaving", () => {
  it("calculates two months free from the real monthly and annual prices", () => {
    expect(annualPlanSaving({ priceUSD: 20, annualPriceUSD: 200, annualMonths: 12 })).toEqual({
      monthlyUSD: 20,
      annualUSD: 200,
      months: 12,
      fullTermAtMonthlyUSD: 240,
      savingUSD: 40,
      savingPct: 17,
      monthsFree: 2,
    })
  })

  it("keeps a fractional discount instead of pretending it is a whole month", () => {
    expect(
      annualPlanSaving({ priceUSD: 20, annualPriceUSD: 210, annualMonths: 12 })?.monthsFree,
    ).toBe(1.5)
  })

  it("returns null when annual billing is not offered", () => {
    expect(annualPlanSaving({ priceUSD: 20, annualPriceUSD: null, annualMonths: 12 })).toBeNull()
  })

  it("returns null for a free plan", () => {
    expect(annualPlanSaving({ priceUSD: 0, annualPriceUSD: 0, annualMonths: 12 })).toBeNull()
  })
})

describe("formatMonthsFree", () => {
  it("pluralises and trims to one decimal", () => {
    expect(formatMonthsFree(1)).toBe("1 month free")
    expect(formatMonthsFree(2)).toBe("2 months free")
    expect(formatMonthsFree(1.5)).toBe("1.5 months free")
    expect(formatMonthsFree(0)).toBe("")
  })
})

describe("planCreditSummary", () => {
  it("uses the catalog annual total and exposes the extra credits", () => {
    const summary = planCreditSummary({
      mirrorCredits: 24_000,
      annualPriceUSD: 200,
      annualCredits: 300_000,
      annualMonths: 12,
      annualIssuance: "monthly",
      bonusCredits: 5_000,
    })

    expect(summary.expectedAnnualCredits).toBe(288_000)
    expect(summary.annualCredits).toBe(300_000)
    expect(summary.extraAnnualCredits).toBe(12_000)
    expect(summary.bonusCredits).toBe(5_000)
    expect(summary.annualIssuance).toBe("monthly")
  })

  it("falls back to monthly × months when the catalog has no annual total", () => {
    const summary = planCreditSummary({
      mirrorCredits: 24_000,
      annualPriceUSD: 200,
      annualCredits: null,
      annualMonths: 12,
      annualIssuance: null,
      bonusCredits: null,
    })

    expect(summary.annualCredits).toBe(288_000)
    expect(summary.extraAnnualCredits).toBe(0)
  })

  it("has no annual credits without an annual price", () => {
    const summary = planCreditSummary({
      mirrorCredits: 24_000,
      annualPriceUSD: null,
      annualCredits: 300_000,
      annualMonths: 12,
      annualIssuance: "monthly",
      bonusCredits: 0,
    })

    expect(summary.annualCredits).toBeNull()
    expect(summary.annualIssuance).toBeNull()
  })
})
