/**
 * Atai — Totalum build profile.
 *
 * The work kind decides the Totalum agent tier and the commercial plan decides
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
 * Builds always use `normal`; edits always use `cheap`. `auto` and `expensive`
 * are never sent, so a build cannot silently pick a costlier tier.
 */
export function buildProfileFromEntitlement(
  set: EntitlementSet,
  kind: TotalumBuildKind,
): TotalumBuildProfile {
  const computePriority = set?.infra?.computePriority === true
  const tier: TotalumAgentTier = kind === "edit" ? "cheap" : "normal"

  return {
    tier,
    engineVersion: computePriority ? "v2" : "default",
    computePriority,
    planId: set?.commercialPlanId ?? "explorer",
    reason:
      kind === "edit"
        ? "edits use the cheap agent tier"
        : computePriority
          ? "priority account builds on the normal tier with the current engine"
          : "builds use the normal tier",
  }
}

/**
 * Fail closed when the plan cannot be resolved: no priority, default engine.
 * The tier still follows the work kind, because builds are always normal and
 * edits always cheap regardless of plan — a lookup failure must not silently
 * downgrade a build.
 */
export function fallbackBuildProfile(kind: TotalumBuildKind): TotalumBuildProfile {
  return {
    tier: kind === "edit" ? "cheap" : "normal",
    engineVersion: "default",
    computePriority: false,
    planId: "explorer",
    reason: `plan lookup failed; ${kind} uses the default engine`,
  }
}
