import { describe, expect, it, vi } from "vitest"
import { renderToStaticMarkup } from "react-dom/server"
import type { ReactNode } from "react"

const { PLANS } = vi.hoisted(() => ({
  PLANS: [
    {
      id: "pro",
      name: "SENTINEL_PRO",
      tagline: "Grow",
      priceUSD: 74.99,
      mirrorCredits: 100_000,
      interval: "monthly",
      active: true,
      features: ["Custom domains"],
      sellable: true,
      popular: true,
    },
    {
      id: "free",
      name: "SENTINEL_FREE",
      tagline: "Start",
      priceUSD: 0,
      mirrorCredits: 500,
      interval: "monthly",
      active: true,
      features: ["Community support"],
      sellable: true,
    },
  ],
}))

vi.mock("@/lib/client/billing-overview", () => ({
  useBillingOverview: () => ({
    session: { id: "user_1" },
    sessionLoading: false,
    data: {
      balance: { total: 0, subscription: 0, permanent: 0 },
      history: [],
      subscription: null,
      plans: PLANS,
      packs: [],
      activeCommercialPlanId: "free",
      businessCount: 0,
    },
    error: null,
    isLoading: false,
    refresh: vi.fn(),
  }),
}))

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn() }),
}))

vi.mock("@/components/settings/settings-shell", () => ({
  SettingsShell: ({ children }: { children?: ReactNode }) => <div>{children}</div>,
}))

vi.mock("@/components/billing/plan-action-button", () => ({
  PlanActionButton: ({ plan }: { plan: { name: string } }) => <span>action:{plan.name}</span>,
}))

import ComparePlansPage from "./page"

describe("/settings/billing/compare", () => {
  it("renders the same database plans in ascending price order", () => {
    const html = renderToStaticMarkup(<ComparePlansPage />)

    expect(html).toContain("Compare plans")
    expect(html).toContain("SENTINEL_FREE")
    expect(html).toContain("SENTINEL_PRO")
    expect(html.indexOf("SENTINEL_FREE")).toBeLessThan(html.indexOf("SENTINEL_PRO"))
    expect(html).toContain("Projects / Businesses")
    expect(html).toContain("Plan features")
    expect(html).toContain("action:SENTINEL_PRO")
  })
})
