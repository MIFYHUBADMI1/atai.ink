import { describe, expect, it, vi } from "vitest"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import type { SubscriptionPlan } from "@/lib/billing/config"
import { PlanComparisonTable } from "./plan-comparison-table"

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
  name: "Free",
  tagline: "Start here",
  priceUSD: 0,
  mirrorCredits: 500,
  interval: "monthly",
  active: true,
  features: ["Community support"],
  notIncluded: ["Custom domains"],
  sellable: true,
  limits: { ...limits, businesses: 1, productionApps: 0, customDomains: 0, monthlyCredits: 500 },
}

const pro: SubscriptionPlan = {
  id: "pro",
  name: "Atai Pro",
  tagline: "Grow",
  priceUSD: 74.99,
  mirrorCredits: 100_000,
  interval: "monthly",
  active: true,
  popular: true,
  features: ["Community support", "Custom domains"],
  sellable: true,
  limits: {
    ...limits,
    businesses: "unlimited",
    productionApps: 10,
    customDomains: 1,
    monthlyCredits: 100_000,
    cofounderTier: "advanced",
  },
}

describe("PlanComparisonTable", () => {
  it("renders the database plans side by side with exact limits and dashes", () => {
    const html = renderToStaticMarkup(
      createElement(PlanComparisonTable, {
        plans: [free, pro],
        allPlans: [free, pro],
        activePlanId: "free",
        billingCycle: "monthly",
      }),
    )

    expect(html).toContain("AI credits &amp; limits")
    expect(html).toContain("Projects / Businesses")
    expect(html).toContain("1 Project")
    expect(html).toContain("Unlimited Projects")
    expect(html).toContain("No apps")
    expect(html).toContain("10 Apps")
    expect(html).toContain("Custom domains")
    expect(html).toContain("Plan features")
    expect(html).toContain("Community support")
    expect(html).toContain("action:Atai Pro")
  })

  it("is horizontally scrollable with a sticky feature column", () => {
    const html = renderToStaticMarkup(
      createElement(PlanComparisonTable, {
        plans: [free, pro],
        allPlans: [free, pro],
        billingCycle: "monthly",
      }),
    )

    expect(html).toContain("overflow-x-auto")
    expect(html).toContain("sticky left-0")
    expect(html).toContain("min-w-[760px]")
  })
})
