import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { BusinessBillingPrompt, LOW_CREDITS_THRESHOLD, billingModeFor } from "./business-billing-card"

describe("business billing prompt", () => {
  it("always asks a free account to upgrade, even when it has permanent credits", () => {
    expect(billingModeFor({ hasPaidPlan: false, available: 500_000 })).toBe("upgrade")
  })

  it("asks a paid account with a healthy balance to add credits", () => {
    expect(billingModeFor({ hasPaidPlan: true, available: LOW_CREDITS_THRESHOLD + 1 })).toBe("add_credits")
  })

  it("warns a paid account at or below the floor", () => {
    expect(billingModeFor({ hasPaidPlan: true, available: LOW_CREDITS_THRESHOLD })).toBe("low_credits")
    expect(billingModeFor({ hasPaidPlan: true, available: 0 })).toBe("low_credits")
  })

  it("renders the low-credit prompt with the live balance", () => {
    const html = renderToStaticMarkup(
      <BusinessBillingPrompt mode="low_credits" available={42_500} onOpen={() => {}} />,
    )

    expect(html).toContain("Running low on credits")
    expect(html).toContain("42,500")
    expect(html).toContain("Top up or upgrade your plan")
  })
})

