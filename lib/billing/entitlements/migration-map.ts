/**
 * Atai — Legacy → commercial plan migration mapping (Phase 3).
 *
 * Critical rule (Phase 2 ADR-2): we NEVER rename the plan id that Dodo uses
 * for renewal resolution. Legacy subscribers keep their `planId` in
 * subscriptionRecords; this module maps that id to the new commercial plan so
 * the entitlement service can compute the correct capability set.
 *
 * Grandfathering: existing free users who already have projects or permanent
 * credits must NOT be silently downgraded when enforcement turns on. They keep
 * production capability (preserveLegacyBehavior) until the migration explicitly
 * re-classifies them.
 *
 * @module lib/billing/entitlements/migration-map
 */

import type { CommercialPlanId } from "./types"
import { PLAN_ORDER } from "@/lib/billing/catalog/plans"

/** Legacy ids as they appear in subscriptionRecords.planId today. */
export const LEGACY_TO_COMMERCIAL: Record<string, CommercialPlanId> = {
  free: "explorer",
  explorer: "starter", // paid $12 builder ≈ new $20 Starter capability
  // The legacy $79 starter had SEO, specialist teams and BI. The $20 Starter
  // does not, so renewals must keep the Premium Starter capability they bought.
  starter: "premium_starter",
  business: "growth",
  professional: "scale",
  enterprise: "enterprise",
  // Identity entries: these were never legacy ids, but a record written by the
  // new commercial flow stores the commercial id in planId. Without these, such
  // a record would fall through to "explorer" (free).
  premium_starter: "premium_starter",
  growth: "growth",
  scale: "scale",
}

/** The canonical commercial plan ids, derived from the catalog order. */
export const COMMERCIAL_PLAN_IDS: readonly CommercialPlanId[] = PLAN_ORDER

export function isCommercialPlanId(value: unknown): value is CommercialPlanId {
  return typeof value === "string" && (COMMERCIAL_PLAN_IDS as readonly string[]).includes(value)
}

export interface ResolvedPlan {
  commercialPlanId: CommercialPlanId
  legacyPlanId: string
  grandfathered: boolean
  preserveLegacyBehavior: boolean
}

export interface ResolveOpts {
  hasProjects?: boolean
  hasPermanentCredits?: boolean
}

export function resolveCommercialPlan(legacyPlanId: string | undefined, opts: ResolveOpts = {}): ResolvedPlan {
  const legacy = legacyPlanId ?? "free"
  const commercial = LEGACY_TO_COMMERCIAL[legacy] ?? "explorer"

  // Legacy free users with existing assets keep production capability.
  const preserveLegacyBehavior = legacy === "free" && (opts.hasProjects === true || opts.hasPermanentCredits === true)

  return {
    commercialPlanId: commercial,
    legacyPlanId: legacy,
    grandfathered: commercial !== legacy || preserveLegacyBehavior,
    preserveLegacyBehavior,
  }
}
