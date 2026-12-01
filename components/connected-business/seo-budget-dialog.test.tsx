import { describe, expect, it } from "vitest"
import { describeSeoBudget, type SeoBudgetCost } from "./seo-budget-dialog"

const cost: SeoBudgetCost = {
  steps: [
    { label: "Reading the live site", value: 40 },
    { label: "First assessment", value: 60 },
    { label: "Technical crawl", value: 900 },
    { label: "AI report", value: 600 },
  ],
  total: 1_600,
  available: 500,
  shortfall: 1_100,
}

describe("SEO budget dialog", () => {
  it("names every step and the exact shortfall before any work runs", () => {
    const copy = describeSeoBudget(cost, "shortfall")
    expect(copy.headline).toContain("1,100")
    expect(copy.lead).toContain("1,600")
    expect(copy.lead).toContain("Nothing has been charged and no step has run")
    expect(copy.cta).toContain("1,100")
  })

  it("explains a low balance after the report without pretending a step failed", () => {
    const copy = describeSeoBudget({ ...cost, available: 200, shortfall: 0 }, "low_balance")
    expect(copy.headline).toContain("balance is low")
    expect(copy.lead).toContain("next run needs a top-up")
  })


})
