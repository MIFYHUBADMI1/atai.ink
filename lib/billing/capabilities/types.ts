import type {
  AICofounderTier,
  EntitlementOp,
  EntitlementSet,
  SupportTier,
  TeamTier,
} from "@/lib/billing/entitlements/types"
import type { InfrastructurePlanId } from "@/lib/infrastructure/plans"

export type CapabilityKind =
  | "toggle"
  | "limit"
  | "tier"
  | "usage"
  | "addon"
  | "role"
  | "baseline"

export type CapabilityGroup =
  | "Baseline"
  | "Build"
  | "Launch & hosting"
  | "Runtime & SDK"
  | "Data"
  | "AI"
  | "Operate"
  | "Grow"
  | "Billing"
  | "Support"
  | "Collaboration"

export type CapabilityAvailability = "launched" | "gated" | "not_launched"

export type CapabilityLimitField =
  | "businesses"
  | "productionApps"
  | "subdomains"
  | "customDomains"

export type CapabilityTierField =
  | "cofounderTier"
  | "teams"
  | "teamCustomization"
  | "computePriority"
  | "support"
  | "infrastructureTier"
  | "lessons"

export type CapabilityEnforcement =
  | { type: "operation"; op: EntitlementOp; agent?: "start" | "scout" | "optimize" | "watch" | "brief" }
  | { type: "limit"; field: CapabilityLimitField }
  | { type: "tier"; field: CapabilityTierField }
  | { type: "usage"; field: "monthlyCredits" }
  | { type: "addon"; productType: "credit_pack" | "growth_package" | "ad_package" | "infrastructure" }
  | { type: "role"; permission: string }
  | { type: "baseline" }
  | { type: "copy_only" }

export type CapabilityValue = boolean | number | "unlimited" | string

export interface CapabilitySelection {
  key: string
  value: CapabilityValue
}

export interface CapabilityDefinition {
  key: string
  label: string
  description: string
  group: CapabilityGroup
  kind: CapabilityKind
  enforcement: CapabilityEnforcement
  availability: CapabilityAvailability
  /** True when the capability is displayed to customers but has no server gate. */
  copyOnly?: boolean
  ui?: {
    min?: number
    max?: number
    unit?: string
    options?: readonly string[]
    unlimited?: boolean
  }
}

export interface CapabilityWarning {
  key: string
  message: string
  severity: "warning" | "error"
}

export interface CapabilityValidation {
  errors: CapabilityWarning[]
  warnings: CapabilityWarning[]
}

export interface CompiledCapabilities {
  entitlement: EntitlementSet
  selections: CapabilitySelection[]
  customerFeatures: string[]
  warnings: CapabilityWarning[]
}

export type CapabilityTierValue =
  | AICofounderTier
  | TeamTier
  | SupportTier
  | InfrastructurePlanId
  | "selected"
  | "full"

export const CAPABILITY_GROUP_ORDER: readonly CapabilityGroup[] = [
  "Baseline",
  "Build",
  "Launch & hosting",
  "Runtime & SDK",
  "Data",
  "AI",
  "Operate",
  "Grow",
  "Billing",
  "Support",
  "Collaboration",
]
