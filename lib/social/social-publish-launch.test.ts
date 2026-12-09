import { describe, expect, it } from "vitest"

import { PLAN_DEFINITIONS, PLAN_ORDER } from "@/lib/billing/catalog/plans"
import { buildEntitlementSet, checkEntitlement } from "@/lib/billing/entitlements/catalog"
import { CAPABILITY_DEFINITIONS } from "@/lib/billing/capabilities/registry"

const COUNTS = {
  businesses: 0,
  productionApps: 0,
  subdomains: 0,
  customDomainsConsumed: 0,
}

describe("social publishing launch", () => {
  it("is launched in the capability registry", () => {
    expect(CAPABILITY_DEFINITIONS.find((item) => item.key === "growth.social_publish")?.availability).toBe("launched")
  })

  it("is included from Premium Starter upward and not on Starter or Explorer", () => {
    for (const plan of PLAN_ORDER) {
      const set = buildEntitlementSet(plan, COUNTS)
      const decision = checkEntitlement(set, "publishSocial")
      const expected = ["premium_starter", "growth", "scale", "enterprise"].includes(plan)
      expect(decision.allowed, plan).toBe(expected)
    }
  })

  it("sells the capability in the plan copy it belongs to", () => {
    expect(PLAN_DEFINITIONS.premium_starter.features).toContain("Social publishing")
    expect(PLAN_DEFINITIONS.growth.features).toContain("Social publishing")
    expect(PLAN_DEFINITIONS.starter.notIncluded).toContain("Social publishing")
  })
})
