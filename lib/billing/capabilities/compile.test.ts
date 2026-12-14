import { describe, expect, it } from "vitest"
import { checkEntitlement } from "@/lib/billing/entitlements/catalog"
import { CAPABILITY_DEFINITIONS } from "./registry"
import {
  capabilitiesFromEntitlementSet,
  compileCapabilities,
  emptyCapabilitySelections,
  validateCapabilitySelections,
} from "./compile"

function select(selections: ReturnType<typeof emptyCapabilitySelections>) {
  return new Map(selections.map((selection) => [selection.key, selection.value]))
}

function withValues(values: Record<string, boolean | number | string>): ReturnType<typeof emptyCapabilitySelections> {
  const map = new Map(Object.entries(values))
  return emptyCapabilitySelections().map((selection) => ({
    key: selection.key,
    value: map.has(selection.key) ? map.get(selection.key)! : selection.value,
  }))
}

describe("capability registry", () => {
  it("has unique keys and every row has a group and enforcement", () => {
    const keys = new Set<string>()
    for (const definition of CAPABILITY_DEFINITIONS) {
      expect(definition.key).toMatch(/^[a-z0-9_.]+$/)
      expect(keys.has(definition.key)).toBe(false)
      keys.add(definition.key)
      expect(definition.group.length).toBeGreaterThan(0)
      expect(definition.enforcement.type.length).toBeGreaterThan(0)
    }
  })

  it("covers the access operations the catalog can grant", () => {
    const operations = new Set(
      CAPABILITY_DEFINITIONS.flatMap((definition) =>
        definition.enforcement.type === "operation" ? [definition.enforcement.op] : [],
      ),
    )
    for (const op of [
      "buildProduction",
      "deploy",
      "provisionDatabase",
      "useStorage",
      "useAICofounder",
      "useSpecialistTeam",
      "customizeSpecialistTeam",
      "useConnectedBusiness",
      "useBusinessApplications",
      "useBusinessMembers",
      "useRuntime",
      "useSdk",
      "useSEO",
      "accessMarketingStudio",
      "accessAds",
      "accessBI",
      "accessMultiBusinessAnalytics",
      "accessCustomerInsights",
      "accessLearningPath",
      "accessPlaybooks",
      "useCompetitionIntel",
      "useMarketingAutomation",
      "publishSocial",
      "useKnowledgeBase",
      "useAgent",
      "forkProject",
    ] as const) {
      expect(operations.has(op)).toBe(true)
    }
  })
})

describe("compileCapabilities", () => {
  it("defaults to a planning-only, zero-capacity plan", () => {
    const compiled = compileCapabilities({
      planId: "custom",
      selections: emptyCapabilitySelections(),
    })
    expect(compiled.entitlement.planningOnly).toBe(true)
    expect(compiled.entitlement.businesses.max).toBe(0)
    expect(compiled.entitlement.productionApps.max).toBe(0)
    expect(compiled.entitlement.subdomains.max).toBe(0)
    expect(compiled.entitlement.customDomainsIncluded.max).toBe(0)
    expect(compiled.entitlement.credits.monthlyGrant).toBe(0)
    expect(compiled.entitlement.ai.teams).toBe("none")
    expect(compiled.entitlement.access?.buildProduction).toBe(false)
    expect(compiled.entitlement.access?.useRuntime).toBe(false)
    expect(compiled.entitlement.access?.useSdk).toBe(false)
  })

  it("marks agents and the knowledge base launched when the plan includes them", () => {
    const compiled = compileCapabilities({
      planId: "scale",
      selections: withValues({ "ai.agents": true, "knowledge.base": true }),
    })

    expect(compiled.entitlement.ai.agents.start).toBe(true)
    expect(compiled.entitlement.availability.agents).toBe(true)
    expect(compiled.entitlement.availability.knowledgeBase).toBe(true)
    expect(checkEntitlement(compiled.entitlement, "useAgent", { agent: "start" }).allowed).toBe(true)
  })

  it("compiles a full growth-style plan", () => {
    const selections = withValues({
      "projects.max": 4,
      "production_apps.max": 4,
      "build.production": true,
      "build.fork": true,
      "hosting.deploy": true,
      "hosting.subdomains.max": 1,
      "hosting.custom_domains.max": 1,
      "hosting.infrastructure_tier": "pro",
      "hosting.storage": true,
      "runtime.api": true,
      "runtime.sdk": true,
      "data.database": true,
      "ai.cofounder": true,
      "ai.cofounder_tier": "advanced",
      "ai.specialist_teams": true,
      "ai.team_tier": "expanded",
      "ai.coding_agents": true,
      "growth.seo": true,
      "growth.ads": true,
      "growth.competition": true,
      "analytics.product": true,
      "learning.paths": true,
      "credits.monthly": 360_000,
    })
    const compiled = compileCapabilities({ planId: "growth", selections })
    const set = compiled.entitlement

    expect(set.planningOnly).toBe(false)
    expect(set.businesses.max).toBe(4)
    expect(set.productionApps.max).toBe(4)
    expect(set.subdomains.max).toBe(1)
    expect(set.customDomainsIncluded.max).toBe(1)
    expect(set.infra.maxTier).toBe("pro")
    expect(set.credits.monthlyGrant).toBe(360_000)
    expect(set.ai.cofounderTier).toBe("advanced")
    expect(set.ai.teams).toBe("expanded")
    expect(set.marketing.seo).toBe(true)
    expect(set.marketing.ads).toBe(true)
    expect(set.bi.financial).toBe(true)
    expect(set.education.paths).toBe(true)
    expect(set.access?.useRuntime).toBe(true)
    expect(set.access?.useSdk).toBe(true)
    expect(checkEntitlement(set, "useRuntime").allowed).toBe(true)
    expect(checkEntitlement(set, "useSEO").allowed).toBe(true)
    expect(checkEntitlement(set, "buildProduction").allowed).toBe(true)
  })

  it("compiles multi-business analytics as an enforced capability", () => {
    const compiled = compileCapabilities({
      planId: "scale",
      selections: withValues({
        "analytics.product": true,
        "analytics.multi_business": true,
      }),
    })

    expect(compiled.entitlement.bi.analytics).toBe(true)
    expect(compiled.entitlement.bi.multiBusiness).toBe(true)
    expect(compiled.entitlement.access?.accessMultiBusinessAnalytics).toBe(true)
    expect(checkEntitlement(compiled.entitlement, "accessMultiBusinessAnalytics").allowed).toBe(true)
    expect(compiled.warnings.map((warning) => warning.key)).not.toContain("analytics.multi_business")
  })

  it("keeps multi-business analytics off when the plan does not grant it", () => {
    const compiled = compileCapabilities({
      planId: "growth",
      selections: withValues({
        "analytics.product": true,
        "analytics.multi_business": false,
      }),
    })

    expect(compiled.entitlement.bi.multiBusiness).toBe(false)
    expect(compiled.entitlement.access?.accessMultiBusinessAnalytics).toBe(false)
    expect(checkEntitlement(compiled.entitlement, "accessMultiBusinessAnalytics").allowed).toBe(false)
  })

  it("does not treat multi-business analytics as a substitute for product analytics", () => {
    const compiled = compileCapabilities({
      planId: "scale",
      selections: withValues({
        "analytics.product": false,
        "analytics.multi_business": true,
      }),
    })

    expect(compiled.entitlement.bi.multiBusiness).toBe(true)
    expect(compiled.entitlement.bi.analytics).toBe(false)
    expect(checkEntitlement(compiled.entitlement, "accessMultiBusinessAnalytics").allowed).toBe(false)
  })

  it("derives the pre-launch Scale fallback as included", () => {
    const base = compileCapabilities({ planId: "scale", selections: emptyCapabilitySelections() }).entitlement
    const legacy = {
      ...base,
      bi: { ...base.bi, analytics: true, multiBusiness: false },
    }
    delete legacy.access
    expect(select(capabilitiesFromEntitlementSet(legacy)).get("analytics.multi_business")).toBe(true)
  })

  it("round-trips multi-business analytics through an entitlement snapshot", () => {
    const compiled = compileCapabilities({
      planId: "scale",
      selections: withValues({
        "analytics.product": true,
        "analytics.multi_business": true,
      }),
    })
    const derived = capabilitiesFromEntitlementSet(compiled.entitlement)
    expect(select(derived).get("analytics.multi_business")).toBe(true)
  })

  it("compiles the three connected-business capabilities", () => {
    const compiled = compileCapabilities({
      planId: "operate",
      selections: withValues({
        "operate.connected_business": true,
        "operate.applications": true,
        "operate.members": false,
      }),
    })
    expect(compiled.entitlement.operate).toEqual({
      connectedBusiness: true,
      applications: true,
      members: false,
    })
    expect(checkEntitlement(compiled.entitlement, "useConnectedBusiness").allowed).toBe(true)
    expect(checkEntitlement(compiled.entitlement, "useBusinessApplications").allowed).toBe(true)
    expect(checkEntitlement(compiled.entitlement, "useBusinessMembers").allowed).toBe(false)
    expect(compiled.warnings.map((warning) => warning.key)).not.toContain("operate.connected_business")
    expect(compiled.warnings.map((warning) => warning.key)).not.toContain("operate.applications")
    expect(compiled.warnings.map((warning) => warning.key)).not.toContain("operate.members")
  })

  it("round-trips connected-business capabilities through a snapshot", () => {
    const compiled = compileCapabilities({
      planId: "operate",
      selections: withValues({
        "operate.connected_business": true,
        "operate.applications": false,
        "operate.members": false,
      }),
    })
    const derived = select(capabilitiesFromEntitlementSet(compiled.entitlement))
    expect(derived.get("operate.connected_business")).toBe(true)
    expect(derived.get("operate.applications")).toBe(false)
    expect(derived.get("operate.members")).toBe(false)
  })

  it("denies runtime and SDK when the plan excludes them", () => {
    const compiled = compileCapabilities({
      planId: "planning",
      selections: emptyCapabilitySelections(),
    })
    expect(checkEntitlement(compiled.entitlement, "useRuntime").allowed).toBe(false)
    expect(checkEntitlement(compiled.entitlement, "useSdk").allowed).toBe(false)
  })

  it("enforces the production-app cap for a new app but not a rebuild", () => {
    const compiled = compileCapabilities({
      planId: "one-app",
      selections: withValues({
        "build.production": true,
        "production_apps.max": 1,
      }),
    })
    compiled.entitlement.productionApps.current = 1
    expect(checkEntitlement(compiled.entitlement, "buildProduction").allowed).toBe(false)
    expect(
      checkEntitlement(compiled.entitlement, "buildProduction", {
        hasExistingProductionApp: true,
      }).allowed,
    ).toBe(true)
  })

  it("supports unlimited capacity", () => {
    const compiled = compileCapabilities({
      planId: "scale",
      selections: withValues({
        "projects.max": "unlimited",
        "production_apps.max": "unlimited",
        "hosting.subdomains.max": "unlimited",
        "hosting.custom_domains.max": "unlimited",
      }),
    })
    expect(compiled.entitlement.businesses.max).toBe("unlimited")
    expect(compiled.entitlement.productionApps.max).toBe("unlimited")
    expect(compiled.entitlement.subdomains.max).toBe(1_000_000)
    expect(compiled.entitlement.customDomainsIncluded.max).toBe(1_000_000)
  })

  it("does not let a disabled specialist-team capability keep a team tier", () => {
    const compiled = compileCapabilities({
      planId: "no-teams",
      selections: withValues({
        "ai.specialist_teams": false,
        "ai.team_tier": "premium",
      }),
    })
    expect(compiled.entitlement.ai.teams).toBe("none")
  })

  it("round-trips selections through an entitlement snapshot", () => {
    const selections = withValues({
      "projects.max": 3,
      "build.production": true,
      "runtime.api": true,
      "ai.cofounder_tier": "core",
      "credits.monthly": 12_000,
    })
    const compiled = compileCapabilities({ planId: "roundtrip", selections })
    const derived = capabilitiesFromEntitlementSet(compiled.entitlement)
    const derivedMap = select(derived)
    expect(derivedMap.get("projects.max")).toBe(3)
    expect(derivedMap.get("build.production")).toBe(true)
    expect(derivedMap.get("runtime.api")).toBe(true)
    expect(derivedMap.get("ai.cofounder_tier")).toBe("core")
    expect(derivedMap.get("credits.monthly")).toBe(12_000)
  })

  it("produces customer-facing feature lines", () => {
    const compiled = compileCapabilities({
      planId: "features",
      selections: withValues({
        "projects.max": 4,
        "build.production": true,
        "growth.seo": true,
        "credits.monthly": 360_000,
      }),
    })
    expect(compiled.customerFeatures).toContain("4 projects")
    expect(compiled.customerFeatures).toContain("Production build")
    expect(compiled.customerFeatures).toContain("SEO audits")
    expect(compiled.customerFeatures).toContain("360,000 monthly credits")
  })
})

describe("validateCapabilitySelections", () => {
  it("rejects unknown keys, duplicates and wrong value types", () => {
    expect(
      validateCapabilitySelections([{ key: "not.real", value: true }]).errors[0]?.message,
    ).toContain("not a known Atai capability")

    expect(
      validateCapabilitySelections([
        { key: "projects.max", value: 1 },
        { key: "projects.max", value: 2 },
      ]).errors[0]?.message,
    ).toContain("selected more than once")

    expect(
      validateCapabilitySelections([{ key: "runtime.api", value: 1 }]).errors[0]?.message,
    ).toContain("must be on or off")
  })

  it("rejects a tier outside the registry options", () => {
    expect(
      validateCapabilitySelections([{ key: "ai.cofounder_tier", value: "super" }]).errors[0]?.message,
    ).toContain("must be one of")
  })

  it("rejects a baseline capability selected per plan", () => {
    expect(
      validateCapabilitySelections([{ key: "baseline.account_security", value: true }]).errors[0]?.message,
    ).toContain("always included")
  })

  it("compiles priority compute into the entitlement set without a copy-only warning", () => {
    const result = compileCapabilities({
      planId: "prod_subscription_scale",
      selections: withValues({ "hosting.compute_priority": true }),
    })
    expect(result.entitlement.infra.computePriority).toBe(true)
    expect(result.warnings.map((warning) => warning.key)).not.toContain("hosting.compute_priority")
  })

  it("warns only for capabilities that are not launched", () => {
    const result = validateCapabilitySelections([
      { key: "growth.marketing_automation", value: true },
      { key: "support.tier", value: "premium" },
      { key: "learning.lessons", value: "full" },
    ])
    expect(result.errors).toHaveLength(0)
    expect(result.warnings.map((warning) => warning.key)).toEqual(["growth.marketing_automation"])
  })
})
