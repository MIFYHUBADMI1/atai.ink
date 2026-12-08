/**
 * Atai — Totalum build profile.
 *
 * The commercial plan decides which Totalum agent tier a build uses and
 * whether the current (v2) engine is requested. This is deliberately a pure
 * mapping: the same rule must be visible in the access view, the build routes
 * and the audit document without three copies drifting apart.
 *
 * Totalum does not expose a queue-priority parameter. "Priority compute" is
 * therefore delivered as: the best available agent tier, the current engine,
 * reserved Atai submission capacity and faster monitoring — never as a claim
 * that Atai can reorder Totalum's shared queue.
 */

import type { CommercialPlanId, EntitlementSet } from "@/lib/billing/entitlements/types"

export type TotalumAgentTier = "cheap" | "normal"
export type TotalumEngineVersion = "v2" | "default"
export type TotalumBuildKind = "build" | "edit"

export interface TotalumBuildProfile {
  /** The tier sent to Totalum on `launch` and `agent/start`. */
  tier: TotalumAgentTier
  /** `v2` is requested only for priority accounts; `default` omits the field. */
  engineVersion: TotalumEngineVersion
  /** True when the account has the priority compute capability. */
  computePriority: boolean
  planId: CommercialPlanId
  /** Short reason used in logs and the audit document. */
  reason: string
}

/**
 * Paid plans build with `normal`; the free/Explorer plan builds with `cheap`.
 * Edits always use `cheap` — they are small, targeted changes and must not
 * consume an expensive or full-build tier.
 */
export function buildProfileFromEntitlement(
  set: EntitlementSet,
  kind: TotalumBuildKind,
): TotalumBuildProfile {
  const computePriority = set.infra.computePriority === true
  const isFree = set.commercialPlanId === "explorer"
  const tier: TotalumAgentTier = kind === "edit" || isFree ? "cheap" : "normal"

  return {
    tier,
    engineVersion: computePriority ? "v2" : "default",
    computePriority,
    planId: set.commercialPlanId,
    reason:
      kind === "edit"
        ? "edits use the cheap agent tier"
        : isFree
          ? "free and no-plan accounts build on the cheap tier"
          : computePriority
            ? "paid priority account builds on the normal tier with the current engine"
            : "paid account builds on the normal tier",
  }
}

/** Fail closed to the cheapest profile when the plan cannot be resolved. */
export function fallbackBuildProfile(kind: TotalumBuildKind): TotalumBuildProfile {
  return {
    tier: "cheap",
    engineVersion: "default",
    computePriority: false,
    planId: "explorer",
    reason: `plan lookup failed; ${kind} falls back to the cheap tier`,
  }
}
