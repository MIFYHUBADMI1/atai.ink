import { describe, expect, it, vi } from "vitest"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import type { SubscriptionPlan } from "@/lib/billing/config"
import { PricingPlanTable } from "./pricing-plan-table"

vi.mock("@/components/billing/plan-action-button", () => ({
  PlanActionButton: ({ plan }: { plan: { name: string } }) => <span>action:{plan.name}</span>,
}))

const limits = {
  businesses: 1 as const,
  productionApps: 1 as const,
  subdomains: 1,
  customDomains: 0,
  infraDefault: "basic",
  infraMax: "basic",
  monthlyCredits: 24_000,
  computePriority: false,
  cofounderTier: "core",
  teams: "none",
  teamCustomization: false,
  marketing: { seo: false, content: false, ads: false, automation: false, socialPublish: false, knowledgeBase: false },
  bi: { financial: false, analytics: false, competitionMonitoring: false, multiBusiness: false, customerInsights: false, knowledgeBase: false },
  education: { paths: false, lessons: "selected" as const, playbooks: false },
  support: "standard",
  agents: { start: false, scout: false, optimize: false, watch: false, brief: false },
  availability: { agents: false, marketingAutomation: false, knowledgeBase: false },
}

const free: SubscriptionPlan = {
  id: "free",
  name: "SENTINEL_FREE",
  tagline: "Start here",
  priceUSD: 0,
  mirrorCredits: 500,
  interval: "monthly",
  active: true,
  features: ["Community support"],
  sellable: true,
  limits: { ...limits, businesses: 1, productionApps: 0, monthlyCredits: 500 },
}

const starter: SubscriptionPlan = {
  id: "starter",
  name: "SENTINEL_STARTER",
  tagline: "Launch",
  priceUSD: 19.99,
  annualPriceUSD: 200,
  annualPurchaseState: "available",
  mirrorCredits: 24_000,
  interval: "monthly",
  active: true,
  popular: true,
  features: ["Custom domains"],
  sellable: true,
  limits,
}

describe("PricingPlanTable", () => {
  it("renders the public comparison structure in ascending price order", () => {
    const html = renderToStaticMarkup(
      createElement(PricingPlanTable, {
        plans: [starter, free],
        allPlans: [starter, free],
        isLoggedIn: false,
        catalogSource: "db",
      }),
    )

    expect(html).toContain("Compare plans")
    expect(html).toContain("SENTINEL_FREE")
    expect(html).toContain("SENTINEL_STARTER")
    expect(html.indexOf("SENTINEL_FREE")).toBeLessThan(html.indexOf("SENTINEL_STARTER"))
    expect(html).toContain("$19.99")
    expect(html).toContain("/mo")
    expect(html).toContain("Projects / Businesses")
    expect(html).toContain("Plan features")
    expect(html).toContain("action:SENTINEL_STARTER")
    expect(html).toContain("Annual")
    expect(html).toContain("−17%")
  })

  it("makes a code-catalog fallback visible", () => {
    const html = renderToStaticMarkup(
      createElement(PricingPlanTable, {
        plans: [free],
        allPlans: [free],
        isLoggedIn: false,
        catalogSource: "code",
      }),
    )

    expect(html).toContain("built-in plan catalog")
  })
})
