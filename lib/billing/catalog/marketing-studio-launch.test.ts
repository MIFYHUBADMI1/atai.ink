import { describe, expect, it } from "vitest"

import { compileCapabilities } from "@/lib/billing/capabilities/compile"
import { CAPABILITY_BY_KEY } from "@/lib/billing/capabilities/registry"
import { buildEntitlementSet, checkEntitlement } from "@/lib/billing/entitlements/catalog"

const COUNTS = { businesses: 1, productionApps: 1, subdomains: 0, customDomainsConsumed: 0 }

describe("marketing studio capability", () => {
  it("is a launched operation, not copy-only wiring", () => {
    const capability = CAPABILITY_BY_KEY.get("growth.content")
    expect(capability).toBeDefined()
    expect(capability?.availability).toBe("launched")
    expect(capability?.copyOnly).toBeUndefined()
    expect(capability?.enforcement).toEqual({ type: "operation", op: "accessMarketingStudio" })
  })

  it("compiles the capability into the marketing content entitlement", () => {
    const compiled = compileCapabilities({
      planId: "custom",
      selections: [{ key: "growth.content", value: true }],
    })
    expect(compiled.entitlement.marketing.content).toBe(true)
    expect(compiled.entitlement.access?.accessMarketingStudio).toBe(true)
    expect(compiled.warnings).toEqual([])
  })

  it("allows Premium Starter and above, and refuses Starter", () => {
    expect(checkEntitlement(buildEntitlementSet("premium_starter", COUNTS), "accessMarketingStudio").allowed).toBe(true)
    expect(checkEntitlement(buildEntitlementSet("growth", COUNTS), "accessMarketingStudio").allowed).toBe(true)
    expect(checkEntitlement(buildEntitlementSet("starter", COUNTS), "accessMarketingStudio").allowed).toBe(false)
    expect(checkEntitlement(buildEntitlementSet("explorer", COUNTS), "accessMarketingStudio").allowed).toBe(false)
  })
})
