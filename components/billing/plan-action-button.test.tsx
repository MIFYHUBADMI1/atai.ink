import { describe, expect, it, vi } from "vitest"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import type { SubscriptionPlan } from "@/lib/billing/config"
import { PlanActionButton } from "./plan-action-button"

vi.mock("@/components/auth/auth-trigger", () => ({
  AuthTrigger: ({ children }: { children?: React.ReactNode }) => (
    <span data-auth="signup">{children}</span>
  ),
}))

vi.mock("@/components/billing/checkout-button", () => ({
  CheckoutButton: ({ children, className }: { children?: React.ReactNode; className?: string }) => (
    <span data-checkout className={className}>{children}</span>
  ),
}))

const free: SubscriptionPlan = {
  id: "free",
  name: "Free",
  tagline: "Start",
  priceUSD: 0,
  mirrorCredits: 500,
  interval: "monthly",
  active: true,
  features: [],
  sellable: true,
}

const starter: SubscriptionPlan = {
  id: "starter",
  name: "Starter",
  tagline: "Launch",
  priceUSD: 19.99,
  mirrorCredits: 24_000,
  interval: "monthly",
  active: true,
  features: [],
  sellable: true,
  purchaseState: "available",
}

describe("PlanActionButton pricing mode", () => {
  it("sends a logged-out free visitor to signup", () => {
    const html = renderToStaticMarkup(
      createElement(PlanActionButton, {
        plan: free,
        allPlans: [free, starter],
        pricing: true,
        isLoggedIn: false,
      }),
    )

    expect(html).toContain('data-auth="signup"')
    expect(html).toContain("Get Started Free")
    expect(html).not.toContain("Free plan")
  })

  it("sends a logged-out paid visitor to signup instead of checkout", () => {
    const html = renderToStaticMarkup(
      createElement(PlanActionButton, {
        plan: starter,
        allPlans: [free, starter],
        pricing: true,
        isLoggedIn: false,
      }),
    )

    expect(html).toContain('data-auth="signup"')
    expect(html).toContain("Get Started")
    expect(html).not.toContain("data-checkout")
  })

  it("uses checkout for a logged-in paid visitor", () => {
    const html = renderToStaticMarkup(
      createElement(PlanActionButton, {
        plan: starter,
        allPlans: [free, starter],
        pricing: true,
        isLoggedIn: true,
      }),
    )

    expect(html).toContain("data-checkout")
    expect(html).toContain("Upgrade plan")
    expect(html).toContain("bg-primary")
    expect(html).toContain("text-primary-foreground")
  })
})
