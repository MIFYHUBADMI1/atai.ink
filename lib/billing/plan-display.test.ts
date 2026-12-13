import { describe, expect, it } from "vitest"
import type { SubscriptionPlan } from "./config"
import {
  annualOfferForPlans,
  bestValuePlanId,
  buildComparisonGroups,
  formatCreditValue,
  formatFeatureLabel,
  formatLimit,
  isStructuredFeatureLabel,
  planCreditValue,
  planHighlights,
  planPriceView,
  sortPlansForDisplay,
} from "./plan-display"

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

function plan(overrides: Partial<SubscriptionPlan> & Pick<SubscriptionPlan, "id" | "name" | "priceUSD">): SubscriptionPlan {
  return {
    tagline: `${overrides.name} tagline`,
    mirrorCredits: 0,
    interval: "monthly",
    active: true,
    features: [],
    sellable: true,
    ...overrides,
  }
}

describe("sortPlansForDisplay", () => {
  it("puts Free first, then ascending price, with contact sales last", () => {
    const sorted = sortPlansForDisplay([
      plan({ id: "scale", name: "Scale", priceUSD: 199.99 }),
      plan({ id: "pro", name: "Atai Pro", priceUSD: 74.99 }),
      plan({ id: "free", name: "Free", priceUSD: 0 }),
      plan({ id: "enterprise", name: "Enterprise", priceUSD: 0, custom: true, purchaseState: "contact" }),
      plan({ id: "starter", name: "Starter", priceUSD: 19.99 }),
    ])

    expect(sorted.map((item) => item.name)).toEqual(["Free", "Starter", "Atai Pro", "Scale", "Enterprise"])
  })
})

describe("formatLimit", () => {
  it("pluralises one and many, and never writes '1 apps'", () => {
    expect(formatLimit(1, "App", "Apps")).toBe("1 App")
    expect(formatLimit(10, "App", "Apps")).toBe("10 Apps")
    expect(formatLimit(1, "Project", "Projects")).toBe("1 Project")
    expect(formatLimit("unlimited", "Project", "Projects")).toBe("Unlimited Projects")
    expect(formatLimit(0, "Custom domain", "Custom domains")).toBe("No custom domains")
  })
})

describe("formatFeatureLabel", () => {
  it("cleans raw unit strings from catalog copy", () => {
    expect(formatFeatureLabel("1 apps")).toBe("1 App")
    expect(formatFeatureLabel("10 apps")).toBe("10 Apps")
    expect(formatFeatureLabel("1 projects")).toBe("1 Project")
  })

  it("drops feature copy that repeats a structured comparison row", () => {
    expect(isStructuredFeatureLabel("280,000 monthly credits")).toBe(true)
    expect(isStructuredFeatureLabel("Support tier: priority")).toBe(true)
    expect(isStructuredFeatureLabel("Social publishing")).toBe(true)
    expect(isStructuredFeatureLabel("Marketing automation")).toBe(true)
    expect(isStructuredFeatureLabel("Multi-business analytics")).toBe(true)
    expect(isStructuredFeatureLabel("1 GB hosting")).toBe(false)
    expect(isStructuredFeatureLabel("Priority builds")).toBe(false)
  })
})

describe("planPriceView", () => {
  it("shows the monthly price with a non-wrapping suffix", () => {
    const price = planPriceView(plan({ id: "starter", name: "Starter", priceUSD: 19.99 }), "monthly")

    expect(price.amount).toBe("$19.99")
    expect(price.suffix).toBe("/mo")
    expect(price.annual).toBe(false)
  })

  it("calculates annual savings from the two prices", () => {
    const starter = plan({
      id: "starter",
      name: "Starter",
      priceUSD: 20,
      annualPriceUSD: 200,
      annualPurchaseState: "available",
    })

    const price = planPriceView(starter, "annual")

    expect(price.amount).toBe("$200")
    expect(price.suffix).toBe("/yr")
    expect(price.note).toBe("Billed $200/yr")
    expect(price.savingsPct).toBe(17)
    expect(price.savingsUSD).toBe(40)
  })

  it("does not show a saving when the annual price is not cheaper", () => {
    const price = planPriceView(
      plan({
        id: "starter",
        name: "Starter",
        priceUSD: 20,
        annualPriceUSD: 240,
        annualPurchaseState: "available",
      }),
      "annual",
    )

    expect(price.savingsPct).toBe(0)
  })
})

describe("annualOfferForPlans", () => {
  it("reports the best real saving in the catalog", () => {
    const offer = annualOfferForPlans([
      plan({ id: "starter", name: "Starter", priceUSD: 20, annualPriceUSD: 200, annualPurchaseState: "available" }),
      plan({ id: "pro", name: "Pro", priceUSD: 80, annualPriceUSD: 720, annualPurchaseState: "available" }),
    ])

    expect(offer.offered).toBe(true)
    expect(offer.maxSavingPct).toBe(25)
  })
})

describe("planHighlights", () => {
  it("uses clean limits and formats credits with commas", () => {
    const highlights = planHighlights(
      plan({
        id: "starter",
        name: "Starter",
        priceUSD: 19.99,
        mirrorCredits: 100_000,
        limits: { ...limits, monthlyCredits: 100_000 },
      }),
    )

    expect(highlights).toContain("100,000 Atai Credits/mo")
    expect(highlights).toContain("1 Project")
    expect(highlights).toContain("1 App")
    expect(highlights.join(" ")).not.toContain("1 apps")
  })
})

describe("buildComparisonGroups", () => {
  it("renders exact limits and dash values for missing capabilities", () => {
    const groups = buildComparisonGroups([
      plan({
        id: "free",
        name: "Free",
        priceUSD: 0,
        mirrorCredits: 500,
        limits: { ...limits, businesses: 1, productionApps: 0, monthlyCredits: 500 },
      }),
      plan({
        id: "pro",
        name: "Atai Pro",
        priceUSD: 74.99,
        mirrorCredits: 100_000,
        limits: { ...limits, businesses: "unlimited", productionApps: 10, monthlyCredits: 100_000 },
      }),
    ])

    const projects = groups.flatMap((group) => group.rows).find((row) => row.label === "Projects / Businesses")
    const apps = groups.flatMap((group) => group.rows).find((row) => row.label === "Active apps")

    expect(projects?.values.free).toBe("1 Project")
    expect(projects?.values.pro).toBe("Unlimited Projects")
    expect(apps?.values.free).toBe("No apps")
    expect(apps?.values.pro).toBe("10 Apps")
  })
})

describe("credit value", () => {
  it("calculates credits per dollar from the selected cycle", () => {
    const starter = plan({
      id: "starter",
      name: "Starter",
      priceUSD: 20,
      annualPriceUSD: 200,
      annualPurchaseState: "available",
      annualCredits: 288_000,
      annualMonths: 12,
      mirrorCredits: 24_000,
      bonusCredits: 5_000,
    })

    expect(planCreditValue(starter, "monthly")?.creditsPerDollar).toBe(1_200)
    expect(formatCreditValue(starter, "monthly")).toBe("1,200 / $1")
    expect(planCreditValue(starter, "annual")?.creditsPerDollar).toBe(1_440)
    expect(formatCreditValue(starter, "annual")).toBe("1,440 / $1")
  })

  it("does not invent a value for a free or contact plan", () => {
    expect(planCreditValue(plan({ id: "free", name: "Free", priceUSD: 0, mirrorCredits: 500 }))).toBeNull()
    expect(
      planCreditValue(plan({ id: "enterprise", name: "Enterprise", priceUSD: 0, custom: true, mirrorCredits: 1_000_000 })),
    ).toBeNull()
  })
})

describe("bestValuePlanId", () => {
  it("marks the plan with the most credits per dollar, not a hardcoded middle plan", () => {
    const starter = plan({ id: "starter", name: "Starter", priceUSD: 20, mirrorCredits: 24_000 })
    const pro = plan({ id: "pro", name: "Atai Pro", priceUSD: 75, mirrorCredits: 100_000 })
    const scale = plan({ id: "scale", name: "Scale", priceUSD: 200, mirrorCredits: 280_000 })

    expect(bestValuePlanId([starter, pro, scale])).toBe("scale")
  })

  it("prefers the catalog's popular plan when the value is tied", () => {
    const first = plan({ id: "first", name: "First", priceUSD: 10, mirrorCredits: 10_000 })
    const second = plan({ id: "second", name: "Second", priceUSD: 20, mirrorCredits: 20_000, popular: true })

    expect(bestValuePlanId([first, second])).toBe("second")
  })

  it("does not badge a single paid plan", () => {
    expect(bestValuePlanId([plan({ id: "starter", name: "Starter", priceUSD: 20, mirrorCredits: 24_000 })])).toBeNull()
  })
})

describe("comparison credit rows", () => {
  it("shows bonus credits and credits per dollar", () => {
    const groups = buildComparisonGroups([
      plan({
        id: "starter",
        name: "Starter",
        priceUSD: 20,
        mirrorCredits: 24_000,
        bonusCredits: 5_000,
        limits,
      }),
    ])

    const rows = groups.flatMap((group) => group.rows)
    expect(rows.find((row) => row.label === "Bonus credits")?.values.starter).toBe("+5,000 one-time")
    expect(rows.find((row) => row.label === "Credits per $1")?.values.starter).toBe("1,200 / $1")
  })
})
