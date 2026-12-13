import { describe, expect, it, vi } from "vitest"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import type { SubscriptionPlan } from "@/lib/billing/config"
import { BillingPlanCard } from "./billing-plan-card"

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

const starter: SubscriptionPlan = {
  id: "starter",
  name: "Starter",
  tagline: "Low-risk entry for solo builders",
  priceUSD: 19.99,
  annualPriceUSD: 200,
  annualPurchaseState: "available",
  mirrorCredits: 24_000,
  interval: "monthly",
  active: true,
  features: [],
  sellable: true,
  limits,
}

describe("BillingPlanCard", () => {
  it("shows clean limits and the compare link", () => {
    const html = renderToStaticMarkup(
      createElement(BillingPlanCard, { plan: starter, allPlans: [starter] }),
    )

    expect(html).toContain("$19.99")
    expect(html).toContain("/mo")
    expect(html).toContain("24,000 Atai Credits/mo")
    expect(html).toContain("1 Project")
    expect(html).toContain("1 App")
    expect(html).not.toContain("1 apps")
    expect(html).toContain("Compare plans")
    expect(html).toContain('href="/settings/billing/compare"')
  })

  it("shows the annual price, billed line and real saving", () => {
    const html = renderToStaticMarkup(
      createElement(BillingPlanCard, {
        plan: starter,
        allPlans: [starter],
        billingCycle: "annual",
      }),
    )

    expect(html).toContain("$200")
    expect(html).toContain("/yr")
    expect(html).toContain("Billed $200/yr")
    expect(html).toContain("Save 17% · $39.88")
    expect(html).not.toContain("$19.99")
  })

  it("shows the catalog's bonus credits on the plan", () => {
    const html = renderToStaticMarkup(
      createElement(BillingPlanCard, {
        plan: { ...starter, bonusCredits: 5_000 },
        allPlans: [starter],
      }),
    )

    expect(html).toContain("+5,000 bonus credits")
  })

  it("marks the database's popular plan without hardcoding a plan name", () => {
    const html = renderToStaticMarkup(
      createElement(BillingPlanCard, {
        plan: { ...starter, name: "Anything The Catalog Calls It", popular: true },
        allPlans: [starter],
      }),
    )

    expect(html).toContain("Anything The Catalog Calls It")
    expect(html).toContain("Most Popular")
  })
})
