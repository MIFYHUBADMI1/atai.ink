import { describe, expect, it } from "vitest"
import type { CommercialPlanId, EntitlementSet } from "@/lib/billing/entitlements/types"
import { buildProfileFromEntitlement, fallbackBuildProfile } from "./build-profile"

function set(planId: CommercialPlanId, computePriority: boolean): EntitlementSet {
  return { commercialPlanId: planId, infra: { computePriority } } as EntitlementSet
}

describe("buildProfileFromEntitlement", () => {
  it("builds a paid priority account on normal + v2", () => {
    const profile = buildProfileFromEntitlement(set("scale", true), "build")
    expect(profile.tier).toBe("normal")
    expect(profile.engineVersion).toBe("v2")
    expect(profile.computePriority).toBe(true)
  })

  it("builds a paid account without priority on normal + default engine", () => {
    const profile = buildProfileFromEntitlement(set("starter", false), "build")
    expect(profile.tier).toBe("normal")
    expect(profile.engineVersion).toBe("default")
    expect(profile.computePriority).toBe(false)
  })

  it("builds a free account on normal + default engine", () => {
    const profile = buildProfileFromEntitlement(set("explorer", false), "build")
    expect(profile.tier).toBe("normal")
    expect(profile.engineVersion).toBe("default")
  })

  it("never uses an expensive or auto tier for edits", () => {
    for (const plan of ["explorer", "starter", "scale"] as CommercialPlanId[]) {
      const profile = buildProfileFromEntitlement(set(plan, true), "edit")
      expect(profile.tier).toBe("cheap")
    }
  })

  it("fails closed without priority but keeps the build tier normal", () => {
    const profile = fallbackBuildProfile("build")
    expect(profile.tier).toBe("normal")
    expect(profile.engineVersion).toBe("default")
    expect(profile.computePriority).toBe(false)
    expect(fallbackBuildProfile("edit").tier).toBe("cheap")
  })

  it("treats a malformed entitlement set as no priority", () => {
    const profile = buildProfileFromEntitlement({} as EntitlementSet, "build")
    expect(profile.tier).toBe("normal")
    expect(profile.engineVersion).toBe("default")
    expect(profile.computePriority).toBe(false)
    expect(profile.planId).toBe("explorer")
  })
})
