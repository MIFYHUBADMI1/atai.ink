import { beforeEach, describe, expect, it, vi } from "vitest"
import { renderToStaticMarkup } from "react-dom/server"
import type { ReactNode } from "react"

const { PLAN, FREE_PLAN, state } = vi.hoisted(() => ({
  PLAN: {
    id: "starter",
    name: "SENTINEL_PLAN",
    tagline: "Resolved plan",
    priceUSD: 89.99,
    mirrorCredits: 150_000,
    interval: "monthly",
    active: true,
    features: [],
  },
  FREE_PLAN: {
    id: "free_plan",
    name: "FREE_PLAN_NAME",
    tagline: "Free catalog plan",
    priceUSD: 0,
    mirrorCredits: 500,
    interval: "monthly",
    active: true,
    features: [],
  },
  state: {
    subscription: null as null | { planId: string; currentPeriodEnd: null; cancelAtPeriodEnd: boolean },
  },
}))

beforeEach(() => {
  state.subscription = null
})

vi.mock("swr", () => ({
  default: () => ({
    data: { subscription: state.subscription, plans: [PLAN, FREE_PLAN] },
    error: null,
    isLoading: false,
    mutate: vi.fn(),
  }),
}))

vi.mock("@/lib/client/api", () => ({
  jsonFetcher: vi.fn(),
}))

vi.mock("@/components/billing/checkout-button", () => ({
  CheckoutButton: ({ productId, children }: { productId: string; children?: ReactNode }) => (
    <span data-product={productId}>{children}</span>
  ),
}))

vi.mock("@/components/billing/plan-change-dialog", () => ({
  PlanChangeDialog: () => null,
}))

import { OnboardingPlanStep } from "./plan-step"

describe("onboarding plan step catalog source", () => {
  it("renders plans from the billing overview API", () => {
    const html = renderToStaticMarkup(
      <OnboardingPlanStep selectedPlanId="starter" onSelect={vi.fn()} />,
    )

    expect(html).toContain("SENTINEL_PLAN")
    expect(html).toContain('data-product="starter"')
    expect(html).toContain("Complete checkout above")
  })

  it("does not ask for checkout when a catalog free plan is selected", () => {
    const html = renderToStaticMarkup(
      <OnboardingPlanStep selectedPlanId="free_plan" onSelect={vi.fn()} />,
    )

    expect(html).toContain("FREE_PLAN_NAME")
    expect(html).not.toContain("Complete checkout above")
  })

  it("does not offer checkout for the plan the account already has", () => {
    state.subscription = { planId: "starter", currentPeriodEnd: null, cancelAtPeriodEnd: false }
    const html = renderToStaticMarkup(
      <OnboardingPlanStep selectedPlanId="starter" onSelect={vi.fn()} />,
    )

    expect(html).not.toContain("data-product=\"starter\"")
    expect(html).toContain("Current plan")
  })
})
