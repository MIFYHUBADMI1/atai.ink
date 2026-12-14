import {
  buildEntitlementSet,
  multiBusinessAnalyticsIncluded,
  type BuildCounts,
} from "@/lib/billing/entitlements/catalog"
import type {
  AICofounderTier,
  EntitlementOp,
  EntitlementSet,
  SupportTier,
  TeamTier,
} from "@/lib/billing/entitlements/types"
import type { InfrastructurePlanId } from "@/lib/infrastructure/plans"
import { CAPABILITY_BY_KEY, CAPABILITY_DEFINITIONS } from "./registry"
import type {
  CapabilityDefinition,
  CapabilitySelection,
  CapabilityValidation,
  CapabilityValue,
  CapabilityWarning,
  CompiledCapabilities,
} from "./types"

export const CAPABILITY_VERSION = "CAPABILITIES_V1"

const ZERO_COUNTS: BuildCounts = {
  businesses: 0,
  productionApps: 0,
  subdomains: 0,
  customDomainsConsumed: 0,
}

const UNLIMITED_COUNT = 1_000_000

function isToggleDefinition(definition: CapabilityDefinition): boolean {
  return definition.kind === "toggle" || definition.kind === "addon"
}

function isIncludedValue(value: CapabilityValue | undefined): boolean {
  if (value === true) return true
  if (typeof value === "number") return value > 0
  if (typeof value === "string") return value !== "" && value !== "none" && value !== "not_included"
  return false
}

function selectionMap(selections: readonly CapabilitySelection[]): Map<string, CapabilityValue> {
  const map = new Map<string, CapabilityValue>()
  for (const selection of selections) map.set(selection.key, selection.value)
  return map
}

function defaultForDefinition(definition: CapabilityDefinition): CapabilityValue {
  switch (definition.kind) {
    case "toggle":
    case "addon":
      return false
    case "limit":
    case "usage":
      return 0
    case "tier": {
      const options = definition.ui?.options ?? []
      if (definition.enforcement.type === "tier" && definition.enforcement.field === "teams") return "none"
      if (definition.enforcement.type === "tier" && definition.enforcement.field === "support") return "community"
      if (definition.enforcement.type === "tier" && definition.enforcement.field === "infrastructureTier") return "testing"
      if (definition.enforcement.type === "tier" && definition.enforcement.field === "lessons") return "selected"
      return options[0] ?? ""
    }
    case "baseline":
    case "role":
      return true
  }
}

/** All editable keys, with safe defaults. Baseline and role rows are display-only. */
export function emptyCapabilitySelections(): CapabilitySelection[] {
  return CAPABILITY_DEFINITIONS.filter(
    (definition) => definition.kind !== "baseline" && definition.kind !== "role",
  ).map((definition) => ({
    key: definition.key,
    value: defaultForDefinition(definition),
  }))
}

function accessValue(set: EntitlementSet, definition: CapabilityDefinition): boolean {
  if (definition.enforcement.type !== "operation") return false
  const op = definition.enforcement.op
  if (set.access?.[op] !== undefined) return set.access[op] === true
  switch (op) {
    case "buildProduction":
    case "deploy":
    case "provisionDatabase":
    case "useStorage":
      return !set.planningOnly
    case "useSEO":
      return set.marketing.seo
    case "accessMarketingStudio":
      return set.marketing.content
    case "accessAds":
      return set.marketing.ads
    case "useCompetitionIntel":
      return set.bi.competitionMonitoring
    case "accessBI":
      return set.bi.financial
    case "accessMultiBusinessAnalytics":
      return multiBusinessAnalyticsIncluded(set)
    case "accessCustomerInsights":
      return set.bi.customerInsights && set.bi.financial && set.bi.analytics
    case "useKnowledgeBase":
      return set.bi.knowledgeBase
    case "accessLearningPath":
      return set.education.paths
    case "accessPlaybooks":
      return set.education.playbooks
    case "useMarketingAutomation":
      return set.marketing.automation
    case "publishSocial":
      return set.marketing.socialPublish
    case "useSpecialistTeam":
      return set.ai.teams !== "none"
    case "customizeSpecialistTeam":
      return set.ai.teamCustomization
    case "useConnectedBusiness":
      return set.operate?.connectedBusiness ?? true
    case "useBusinessApplications":
      return set.operate?.applications ?? true
    case "useBusinessMembers":
      return set.operate?.members ?? true
    case "useAgent":
      return set.ai.agents.start
    case "useAICofounder":
    case "useRuntime":
    case "useSdk":
      return true
    default:
      return true
  }
}

function limitValue(set: EntitlementSet, definition: CapabilityDefinition): CapabilityValue {
  if (definition.enforcement.type !== "limit") return 0
  switch (definition.enforcement.field) {
    case "businesses":
      return set.businesses.max
    case "productionApps":
      return set.productionApps.max
    case "subdomains":
      return set.subdomains.max >= UNLIMITED_COUNT ? "unlimited" : set.subdomains.max
    case "customDomains":
      return set.customDomainsIncluded.max >= UNLIMITED_COUNT ? "unlimited" : set.customDomainsIncluded.max
  }
}

function tierValue(set: EntitlementSet, definition: CapabilityDefinition): CapabilityValue {
  if (definition.enforcement.type !== "tier") return ""
  switch (definition.enforcement.field) {
    case "cofounderTier":
      return set.ai.cofounderTier
    case "teams":
      return set.ai.teams
    case "teamCustomization":
      return set.ai.teamCustomization
    case "computePriority":
      return set.infra.computePriority
    case "support":
      return set.support
    case "infrastructureTier":
      return set.infra.maxTier ?? set.infra.defaultTier ?? "testing"
    case "lessons":
      return set.education.lessons
  }
}

/** Derive an editable selection set from an existing entitlement snapshot. */
export function capabilitiesFromEntitlementSet(
  set: EntitlementSet | null | undefined,
): CapabilitySelection[] {
  if (!set) return emptyCapabilitySelections()
  return CAPABILITY_DEFINITIONS.filter(
    (definition) => definition.kind !== "baseline" && definition.kind !== "role",
  ).map((definition) => {
    if (definition.kind === "toggle") {
      if (definition.enforcement.type === "tier") {
        return { key: definition.key, value: tierValue(set, definition) }
      }
      return { key: definition.key, value: accessValue(set, definition) }
    }
    if (definition.kind === "limit") {
      return { key: definition.key, value: limitValue(set, definition) }
    }
    if (definition.kind === "tier") {
      return { key: definition.key, value: tierValue(set, definition) }
    }
    if (definition.kind === "usage") {
      return { key: definition.key, value: set.credits.monthlyGrant ?? 0 }
    }
    return { key: definition.key, value: false }
  })
}

function applyLimit(set: EntitlementSet, field: string, value: CapabilityValue): void {
  if (field === "businesses") {
    set.businesses.max = value === "unlimited" ? "unlimited" : Math.max(0, Number(value) || 0)
  } else if (field === "productionApps") {
    set.productionApps.max = value === "unlimited" ? "unlimited" : Math.max(0, Number(value) || 0)
  } else if (field === "subdomains") {
    set.subdomains.max = value === "unlimited" ? UNLIMITED_COUNT : Math.max(0, Number(value) || 0)
  } else if (field === "customDomains") {
    set.customDomainsIncluded.max = value === "unlimited" ? UNLIMITED_COUNT : Math.max(0, Number(value) || 0)
  }
}

function applyTier(set: EntitlementSet, field: string, value: CapabilityValue): void {
  if (field === "cofounderTier") {
    set.ai.cofounderTier = String(value) as AICofounderTier
  } else if (field === "teams") {
    set.ai.teams = String(value) as TeamTier
  } else if (field === "teamCustomization") {
    set.ai.teamCustomization = value === true
  } else if (field === "computePriority") {
    set.infra.computePriority = value === true
  } else if (field === "support") {
    set.support = String(value) as SupportTier
  } else if (field === "infrastructureTier") {
    const tier = String(value) as InfrastructurePlanId
    set.infra.maxTier = tier
    set.infra.defaultTier = set.infra.defaultTier ?? tier
  } else if (field === "lessons") {
    set.education.lessons = value === "full" ? "full" : "selected"
  }
}

function applyAccess(set: EntitlementSet, op: EntitlementOp, included: boolean): void {
  set.access = { ...(set.access ?? {}), [op]: included }
  switch (op) {
    case "useSEO":
      set.marketing.seo = included
      break
    case "accessMarketingStudio":
      set.marketing.content = included
      break
    case "accessAds":
      set.marketing.ads = included
      break
    case "useCompetitionIntel":
      set.bi.competitionMonitoring = included
      break
    case "accessBI":
      set.bi.financial = included
      set.bi.analytics = included
      break
    case "accessMultiBusinessAnalytics":
      set.bi.multiBusiness = included
      break
    case "accessCustomerInsights":
      set.bi.customerInsights = included
      break
    case "useKnowledgeBase":
      set.bi.knowledgeBase = included
      set.marketing.knowledgeBase = included
      set.availability = { ...set.availability, knowledgeBase: included }
      break
    case "accessLearningPath":
      set.education.paths = included
      break
    case "accessPlaybooks":
      set.education.playbooks = included
      break
    case "useMarketingAutomation":
      set.marketing.automation = included
      break
    case "publishSocial":
      set.marketing.socialPublish = included
      break
    case "useSpecialistTeam":
      if (!included) set.ai.teams = "none"
      else if (set.ai.teams === "none") set.ai.teams = "core"
      break
    case "useConnectedBusiness":
      set.operate = { ...(set.operate ?? { connectedBusiness: true, applications: true, members: true }), connectedBusiness: included }
      break
    case "useBusinessApplications":
      set.operate = { ...(set.operate ?? { connectedBusiness: true, applications: true, members: true }), applications: included }
      break
    case "useBusinessMembers":
      set.operate = { ...(set.operate ?? { connectedBusiness: true, applications: true, members: true }), members: included }
      break
    case "useAgent":
      set.ai.agents = included
        ? { start: true, scout: true, optimize: true, watch: true, brief: true }
        : { start: false, scout: false, optimize: false, watch: false, brief: false }
      set.availability = { ...set.availability, agents: included }
      break
    default:
      break
  }
}

function featureLine(definition: CapabilityDefinition, value: CapabilityValue): string | null {
  if (!isIncludedValue(value)) return null
  if (definition.kind === "usage") {
    return `${Number(value).toLocaleString()} monthly credits`
  }
  if (definition.kind === "limit") {
    if (value === "unlimited") return `${definition.label}: unlimited`
    return `${Number(value).toLocaleString()} ${definition.ui?.unit ?? definition.label.toLowerCase()}`
  }
  if (definition.kind === "tier") {
    return `${definition.label}: ${String(value)}`
  }
  if (definition.kind === "addon") {
    return `${definition.label} available`
  }
  if (definition.kind === "toggle") {
    return definition.label
  }
  return null
}

/**
 * Compile admin selections into the canonical EntitlementSet.
 *
 * The compiler starts from the conservative Explorer shape, then applies the
 * selections. Missing selections therefore never grant a paid capability.
 */
export function compileCapabilities(input: {
  planId: string
  selections: readonly CapabilitySelection[]
  counts?: BuildCounts
}): CompiledCapabilities {
  const counts = input.counts ?? ZERO_COUNTS
  const set = buildEntitlementSet("explorer", counts)
  set.commercialPlanId = input.planId as EntitlementSet["commercialPlanId"]
  set.grandfathered = false
  set.preserveLegacyBehavior = false
  set.entitlementSource = "pinned"
  set.access = {}

  const map = selectionMap(input.selections)
  const warnings: CapabilityWarning[] = []

  for (const definition of CAPABILITY_DEFINITIONS) {
    const value = map.get(definition.key)
    if (value === undefined) continue
    if (definition.availability === "not_launched" && isIncludedValue(value)) {
      warnings.push({
        key: definition.key,
        severity: "warning",
        message: `${definition.label} is not launched and will remain unavailable to customers.`,
      })
    }
    if (definition.copyOnly && isIncludedValue(value)) {
      warnings.push({
        key: definition.key,
        severity: "warning",
        message: `${definition.label} has no server enforcement yet; the selection is copy only.`,
      })
    }
    if (definition.kind === "limit" && definition.enforcement.type === "limit") {
      applyLimit(set, definition.enforcement.field, value)
    } else if (
      (definition.kind === "tier" || definition.kind === "toggle") &&
      definition.enforcement.type === "tier"
    ) {
      applyTier(set, definition.enforcement.field, value)
    } else if (definition.kind === "usage") {
      set.credits = { ...set.credits, monthlyGrant: Math.max(0, Number(value) || 0) }
    }
  }

  // Access is aggregated so aliases that share one operation (specialist
  // teams + coding agents) cannot accidentally deny each other.
  const accessByOp = new Map<EntitlementOp, boolean>()
  for (const definition of CAPABILITY_DEFINITIONS) {
    if (definition.kind !== "toggle" || definition.enforcement.type !== "operation") continue
    const value = map.get(definition.key)
    if (value === undefined) continue
    const current = accessByOp.get(definition.enforcement.op) ?? false
    accessByOp.set(definition.enforcement.op, current || value === true)
  }
  for (const [op, included] of accessByOp) applyAccess(set, op, included)

  const productionAllowed = accessByOp.get("buildProduction") === true
  set.planningOnly = !(
    productionAllowed ||
    accessByOp.get("deploy") === true ||
    accessByOp.get("provisionDatabase") === true ||
    accessByOp.get("useStorage") === true
  )

  if (set.ai.teams === "none" && accessByOp.get("useSpecialistTeam") === true) {
    set.ai.teams = "core"
  }

  const customerFeatures = input.selections
    .map((selection) => {
      const definition = CAPABILITY_BY_KEY.get(selection.key)
      if (!definition) return null
      return featureLine(definition, selection.value)
    })
    .filter((line): line is string => Boolean(line))

  return {
    entitlement: set,
    selections: input.selections.map((selection) => ({ ...selection })),
    customerFeatures,
    warnings,
  }
}

/** Validate admin selections against the registry before persistence. */
export function validateCapabilitySelections(
  selections: readonly CapabilitySelection[],
): CapabilityValidation {
  const errors: CapabilityWarning[] = []
  const warnings: CapabilityWarning[] = []
  const seen = new Set<string>()

  for (const selection of selections) {
    if (seen.has(selection.key)) {
      errors.push({
        key: selection.key,
        severity: "error",
        message: `${selection.key} is selected more than once.`,
      })
      continue
    }
    seen.add(selection.key)
    const definition = CAPABILITY_BY_KEY.get(selection.key)
    if (!definition) {
      errors.push({
        key: selection.key,
        severity: "error",
        message: `${selection.key} is not a known Atai capability.`,
      })
      continue
    }
    if (definition.kind === "baseline" || definition.kind === "role") {
      errors.push({
        key: selection.key,
        severity: "error",
        message: `${definition.label} is always included and cannot be selected per plan.`,
      })
      continue
    }
    if (definition.kind === "toggle" || definition.kind === "addon") {
      if (typeof selection.value !== "boolean") {
        errors.push({
          key: selection.key,
          severity: "error",
          message: `${definition.label} must be on or off.`,
        })
      }
    } else if (definition.kind === "limit") {
      if (selection.value === "unlimited") {
        if (!definition.ui?.unlimited) {
          errors.push({
            key: selection.key,
            severity: "error",
            message: `${definition.label} cannot be unlimited.`,
          })
        }
      } else if (
        typeof selection.value !== "number" ||
        !Number.isInteger(selection.value) ||
        selection.value < (definition.ui?.min ?? 0) ||
        (definition.ui?.max !== undefined && selection.value > definition.ui.max)
      ) {
        errors.push({
          key: selection.key,
          severity: "error",
          message: `${definition.label} must be a whole number between ${definition.ui?.min ?? 0} and ${definition.ui?.max ?? "any"}.`,
        })
      }
    } else if (definition.kind === "tier") {
      const options = definition.ui?.options ?? []
      if (typeof selection.value !== "string" || !options.includes(selection.value)) {
        errors.push({
          key: selection.key,
          severity: "error",
          message: `${definition.label} must be one of: ${options.join(", ")}.`,
        })
      }
    } else if (definition.kind === "usage") {
      if (
        typeof selection.value !== "number" ||
        !Number.isInteger(selection.value) ||
        selection.value < (definition.ui?.min ?? 0) ||
        (definition.ui?.max !== undefined && selection.value > definition.ui.max)
      ) {
        errors.push({
          key: selection.key,
          severity: "error",
          message: `${definition.label} must be a whole number between ${definition.ui?.min ?? 0} and ${definition.ui?.max ?? "any"}.`,
        })
      }
    }

    if (definition.availability === "not_launched" && isIncludedValue(selection.value)) {
      warnings.push({
        key: selection.key,
        severity: "warning",
        message: `${definition.label} is not launched. It will be stored but remain unavailable.`,
      })
    }
    if (definition.copyOnly && isIncludedValue(selection.value)) {
      warnings.push({
        key: selection.key,
        severity: "warning",
        message: `${definition.label} has no server enforcement yet. It is copy only.`,
      })
    }
  }

  return { errors, warnings }
}

export function capabilityIncluded(value: CapabilityValue | undefined): boolean {
  return isIncludedValue(value)
}

export { isToggleDefinition }
