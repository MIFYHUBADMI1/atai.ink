import { describe, expect, it } from "vitest"

import { compileCapabilities } from "@/lib/billing/capabilities/compile"
import { CAPABILITY_BY_KEY } from "@/lib/billing/capabilities/registry"
import { buildEntitlementSet, checkEntitlement } from "@/lib/billing/entitlements/catalog"

const COUNTS = { businesses: 1, productionApps: 1, subdomains: 0, customDomainsConsumed: 0 }

const OPERATE = [
  ["operate.connected_business", "useConnectedBusiness", "connectedBusiness"],
  ["operate.applications", "useBusinessApplications", "applications"],
  ["operate.members", "useBusinessMembers", "members"],
] as const

describe("connected-business operate capabilities", () => {
  it.each(OPERATE)("%s is a launched operation, not copy-only wiring", (key, op) => {
    const capability = CAPABILITY_BY_KEY.get(key)
    expect(capability).toBeDefined()
    expect(capability?.availability).toBe("launched")
    expect(capability?.copyOnly).toBeUndefined()
    expect(capability?.enforcement).toEqual({ type: "operation", op })
  })

  it.each(OPERATE)("%s compiles into the operate entitlement", (key, op, field) => {
    const compiled = compileCapabilities({
      planId: "custom",
      selections: [{ key, value: true }],
    })
    expect(compiled.entitlement.operate?.[field]).toBe(true)
    expect(compiled.entitlement.access?.[op]).toBe(true)
    expect(compiled.warnings).toEqual([])
  })

  it("refuses an operate capability the plan explicitly excludes", () => {
    const set = buildEntitlementSet("growth", COUNTS)
    set.operate = { connectedBusiness: true, applications: false, members: false }
    expect(checkEntitlement(set, "useConnectedBusiness").allowed).toBe(true)
    expect(checkEntitlement(set, "useBusinessApplications")).toMatchObject({
      allowed: false,
      code: "BUSINESS_APPLICATIONS_UNAVAILABLE",
    })
    expect(checkEntitlement(set, "useBusinessMembers")).toMatchObject({
      allowed: false,
      code: "BUSINESS_MEMBERS_UNAVAILABLE",
    })
  })
})
