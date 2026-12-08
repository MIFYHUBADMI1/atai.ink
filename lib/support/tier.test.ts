import { describe, expect, it } from "vitest"
import { buildEntitlementSet } from "@/lib/billing/entitlements/catalog"
import { supportPlanFor, supportPlanFromEntitlement, SUPPORT_PLANS } from "./tier"

const COUNTS = { businesses: 0, productionApps: 0, subdomains: 0, customDomainsConsumed: 0 }

describe("support tiers", () => {
  it("routes every tier to a distinct queue with an increasing priority", () => {
    const tiers = ["community", "standard", "direct", "priority", "premium"] as const
    const plans = tiers.map((tier) => supportPlanFor(tier))
    expect(new Set(plans.map((plan) => plan.queue)).size).toBe(tiers.length)
    expect(plans.map((plan) => plan.priority)).toEqual([0, 1, 2, 3, 4])
  })

  it("falls back to community for a missing or unknown tier", () => {
    expect(supportPlanFor(null)).toBe(SUPPORT_PLANS.community)
    expect(supportPlanFor(undefined)).toBe(SUPPORT_PLANS.community)
    expect(supportPlanFor("nope" as never)).toBe(SUPPORT_PLANS.community)
  })

  it("reads the support tier from the entitlement set", () => {
    const growth = buildEntitlementSet("growth", COUNTS)
    expect(supportPlanFromEntitlement(growth).tier).toBe("direct")
    expect(supportPlanFromEntitlement(null).tier).toBe("community")
  })
})
