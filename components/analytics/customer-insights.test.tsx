import { describe, expect, it } from "vitest"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"

import { CustomerInsightsPanel } from "./customer-insights"

describe("CustomerInsightsPanel", () => {
  it("does not show the report preview when the plan does not include it", () => {
    const html = renderToStaticMarkup(
      createElement(CustomerInsightsPanel, {
        canAccess: false,
        denialMessage: "Customer insights requires Scale or higher.",
      }),
    )

    expect(html).toContain("Customer insights")
    expect(html).toContain("This report is not included in your current plan.")
    expect(html).toContain("Customer insights requires Scale or higher.")
    expect(html).toContain("See plans")
    expect(html).not.toContain("Cohort retention by signup week")
    expect(html).not.toContain("The early action that predicts staying")
    expect(html).not.toContain("User timelines, at-risk exports and AI handoff")
  })
})
