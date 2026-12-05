import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import { PlanCard } from "./plan-card"
import type { SubscriptionPlan } from "@/lib/billing/config"

const plan: SubscriptionPlan = {
  id: "premium_starter",
  name: "Premium Starter",
  tagline: "Launch your first real business with the full toolkit.",
  priceUSD: 89.99,
  mirrorCredits: 117_000,
  interval: "monthly",
  active: true,
  features: ["A feature"],
  purchaseState: "available",
}

describe("PlanCard", () => {
  it("shows the pinned grant on the active plan card", () => {
    const html = renderToStaticMarkup(
      <PlanCard
        plan={plan}
        activePlanId="premium_starter"
        activePriceUSD={79}
        activeMonthlyCredits={150_000}
        isLoggedIn
        allPlans={[plan]}
      />,
    )

    expect(html).toContain("$79")
    expect(html).not.toContain("$89.99")
    expect(html).toContain("150,000")
    expect(html).not.toContain("117,000")
  })

  it("shows the catalog grant when the card is not the active plan", () => {
    const html = renderToStaticMarkup(
      <PlanCard plan={plan} activePlanId={null} isLoggedIn allPlans={[plan]} />,
    )

    expect(html).toContain("117,000")
  })
})
