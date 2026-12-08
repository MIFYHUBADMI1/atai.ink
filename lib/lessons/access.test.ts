import { describe, expect, it } from "vitest"
import { buildEntitlementSet } from "@/lib/billing/entitlements/catalog"
import { lessonLibraryAccessFromEntitlement } from "./access"

const COUNTS = { businesses: 0, productionApps: 0, subdomains: 0, customDomainsConsumed: 0 }

describe("lesson library access", () => {
  it("limits the selected tier to the core curriculum", () => {
    const set = buildEntitlementSet("starter", COUNTS)
    expect(set.education.lessons).toBe("selected")
    expect(lessonLibraryAccessFromEntitlement(set)).toMatchObject({
      tier: "selected",
      full: false,
      includeCurated: false,
    })
  })

  it("opens curated lessons and paths for the full tier", () => {
    const set = buildEntitlementSet("growth", COUNTS)
    expect(set.education.lessons).toBe("full")
    expect(lessonLibraryAccessFromEntitlement(set)).toMatchObject({
      tier: "full",
      full: true,
      includeCurated: true,
    })
  })

  it("defaults to the core curriculum when no plan is available", () => {
    expect(lessonLibraryAccessFromEntitlement(null)).toMatchObject({
      tier: "selected",
      full: false,
      includeCurated: false,
    })
  })
})
