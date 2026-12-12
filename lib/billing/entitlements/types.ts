/**
 * Atai — Centralized Entitlement types (Phase 3, built on Phase 2 design).
 *
 * These types are the contract for the single authoritative entitlement
 * service. Every route, server action, background job and Runtime endpoint
 * resolves access through `EntitlementSet` + `checkEntitlement` — never by
 * reading plan names or prices from the client.
 *
 * @module lib/billing/entitlements/types
 */

import type { InfrastructurePlanId } from "@/lib/infrastructure/plans"

export type CommercialPlanId = "explorer" | "starter" | "premium_starter" | "growth" | "scale" | "enterprise"

export type EntitlementOp =
  | "createProject"
  | "forkProject"
  | "buildProduction"
  | "deploy"
  | "provisionDatabase"
  | "useStorage"
  | "connectSubdomain"
  | "registerCustomDomain"
  | "useAICofounder"
  | "useSpecialistTeam"
  | "customizeSpecialistTeam"
  | "useConnectedBusiness"
  | "useBusinessApplications"
  | "useBusinessMembers"
  | "useRuntime"
  | "useSdk"
  | "useAgent"
  | "useCompetitionIntel"
  | "useMarketingAutomation"
  | "publishSocial"
  | "useSEO"
  | "accessMarketingStudio"
  | "useKnowledgeBase"
  | "accessLearningPath"
  | "accessPlaybooks"
  | "accessBI"
  | "accessMultiBusinessAnalytics"
  | "accessCustomerInsights"
  | "accessAds"

export type AICofounderTier = "limited" | "core" | "advanced" | "premium"
export type TeamTier = "none" | "core" | "expanded" | "premium"
export type SupportTier = "community" | "standard" | "direct" | "priority" | "premium"

/**
 * The fully resolved authorization view for one account.
 * Computed by the entitlement service; never constructed from client input.
 */
export interface EntitlementSet {
  commercialPlanId: CommercialPlanId
  legacyPlanId?: string
  entitlementVersion: string
  grandfathered: boolean
  /** Legacy free users keep production capability during the transition. */
  preserveLegacyBehavior: boolean
  /** True only for genuine planning-only (new Explorer) accounts. */
  planningOnly: boolean
  /**
   * Where this resolved set came from. Informational only — never used for an
   * authorization decision. `pinned` means a frozen purchase snapshot;
   * `review_provisional` means a provisional snapshot frozen pending review;
   * `needs_review` means no snapshot exists yet and legacy compatibility is
   * being preserved until the migration pins the record.
   */
  entitlementSource?: "pinned" | "legacy" | "free" | "review_provisional" | "needs_review"

  /**
   * Explicit capability decisions compiled from the commercial catalog.
   * `false` denies the operation before the legacy plan rules run; `true`
   * lets the normal operation checks continue. Undefined preserves the
   * pre-capability behaviour for legacy snapshots.
   */
  access?: Partial<Record<EntitlementOp, boolean>>

  businesses: { max: number | "unlimited"; current: number }
  productionApps: { max: number | "unlimited"; current: number }
  subdomains: { max: number; current: number }
  customDomainsIncluded: { max: number; consumed: number }

  infra: {
    defaultTier: InfrastructurePlanId | null
    maxTier: InfrastructurePlanId | null
    storageBytes: number | null
    computePriority: boolean
  }

  credits: {
    /** Provisional + admin-overridable. Final value set by Phase 4 financial model. */
    monthlyGrant: number | null
    planningOnlyAmount: number | null
    consumptionOrder: ("subscription" | "permanent")[]
  }

  ai: {
    cofounderTier: AICofounderTier
    teams: TeamTier
    teamCustomization: boolean
    agents: { start: boolean; scout: boolean; optimize: boolean; watch: boolean; brief: boolean }
  }

  /** The connected-business surface and the two things it manages. */
  operate: {
    connectedBusiness: boolean
    applications: boolean
    members: boolean
  }

  marketing: {
    seo: boolean
    content: boolean
    ads: boolean
    automation: boolean
    socialPublish: boolean
    knowledgeBase: boolean
  }

  bi: {
    financial: boolean
    analytics: boolean
    competitionMonitoring: boolean
    multiBusiness: boolean
    customerInsights: boolean
    knowledgeBase: boolean
  }

  education: { paths: boolean; lessons: "selected" | "full"; playbooks: boolean }
  support: SupportTier

  /** Gates UI advertising of not-yet-launched Scale features (hard rule #3). */
  availability: { agents: boolean; marketingAutomation: boolean; knowledgeBase: boolean }
}

export interface EntitlementCheck {
  allowed: boolean
  code?: string
  reason?: string
}

/** Presentation-safe entitlement decision for one operation. */
export type OperationAccess = EntitlementCheck

/**
 * Server-computed access view for one project. The frontend may use it to
 * disable actions and explain limits, but the same checks are enforced again
 * on the mutating request — this object is never an authorization token.
 */
export interface ProjectAccessView {
  customDomain: OperationAccess & { limit: number; consumed: number }
  subdomain: OperationAccess & { limit: number; current: number }
  storage: OperationAccess & { limitBytes: number | null; usedBytes: number }
  database: OperationAccess
  specialistTeam: OperationAccess
  competition: OperationAccess
  agent: OperationAccess
  /** Presentation-only description of the Totalum build profile. */
  computePriority: {
    enabled: boolean
    buildTier: "cheap" | "normal"
    editTier: "cheap"
    engine: "v2" | "default"
  }
}
