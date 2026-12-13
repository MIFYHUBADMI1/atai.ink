import { describe, expect, it } from "vitest"
import { PLAN_DEFINITIONS } from "@/lib/billing/catalog/plans"
import type { EntitlementSet } from "@/lib/billing/entitlements/types"
import { planLimitsFromBase, planLimitsFromEntitlement } from "./plan-limits"

describe("planLimitsFromBase", () => {
  it("projects the code catalog limits without the authorization service", () => {
    const limits = planLimitsFromBase(PLAN_DEFINITIONS.starter.base, 24_000)

    expect(limits.businesses).toBe(1)
    expect(limits.productionApps).toBe(1)
    expect(limits.subdomains).toBe(1)
    expect(limits.monthlyCredits).toBe(24_000)
    expect(limits.marketing.seo).toBe(false)
  })
})

describe("planLimitsFromEntitlement", () => {
  it("normalises a stored entitlement snapshot", () => {
    const snapshot = {
      businesses: { max: "unlimited", current: 0 },
      productionApps: { max: 10, current: 0 },
      subdomains: { max: 5, current: 0 },
      customDomainsIncluded: { max: 2, consumed: 0 },
      infra: { defaultTier: "business", maxTier: "scale", storageBytes: null, computePriority: true },
      credits: { monthlyGrant: 100_000, planningOnlyAmount: null, consumptionOrder: ["subscription", "permanent"] },
      ai: {
        cofounderTier: "advanced",
        teams: "expanded",
        teamCustomization: true,
        agents: { start: true, scout: false, optimize: false, watch: false, brief: false },
      },
      marketing: { seo: true, content: true, ads: true, automation: false, socialPublish: true, knowledgeBase: false },
      bi: { financial: true, analytics: true, competitionMonitoring: true, multiBusiness: false, customerInsights: false, knowledgeBase: false },
      education: { paths: true, lessons: "full", playbooks: true },
      support: "direct",
      availability: { agents: false, marketingAutomation: false, knowledgeBase: false },
    } as unknown as EntitlementSet

    const limits = planLimitsFromEntitlement(snapshot)

    expect(limits).toMatchObject({
      businesses: "unlimited",
      productionApps: 10,
      subdomains: 5,
      customDomains: 2,
      monthlyCredits: 100_000,
      computePriority: true,
      cofounderTier: "advanced",
      teams: "expanded",
      support: "direct",
    })
    expect(limits?.marketing.ads).toBe(true)
    expect(limits?.education.lessons).toBe("full")
  })

  it("returns undefined when the plan has no snapshot", () => {
    expect(planLimitsFromEntitlement(null)).toBeUndefined()
  })
})
