import "server-only"

import { logger } from "@/lib/logging/logger"
import type { EntitlementSet } from "@/lib/billing/entitlements/types"
import { resolvePublicCommercialCatalog } from "./published-resolver"

/**
 * The free plan is a catalog plan like any other, but it has no subscription
 * record. Resolve its published entitlement snapshot and attach live counts.
 * A missing or broken catalog returns null so the caller keeps the conservative
 * code-defined Explorer fallback.
 */
export async function resolveFreePlanEntitlement(counts: {
  businesses: number
  productionApps: number
  subdomains: number
  customDomainsConsumed: number
}): Promise<EntitlementSet | null> {
  try {
    const catalog = await resolvePublicCommercialCatalog()
    const entry = catalog.entries.find(
      (candidate) => candidate.product.type === "subscription" && candidate.version.saleMode === "free",
    )
    const snapshot = entry?.version.entitlement?.snapshot
    if (!snapshot) return null
    const set = JSON.parse(JSON.stringify(snapshot)) as EntitlementSet
    set.businesses.current = counts.businesses
    set.productionApps.current = counts.productionApps
    set.subdomains.current = counts.subdomains
    set.customDomainsIncluded.consumed = counts.customDomainsConsumed
    set.entitlementSource = "free"
    return set
  } catch (e) {
    logger.warn("billing.free-plan", "free plan catalog read failed; using code fallback", {
      error: e instanceof Error ? e.message : String(e),
    })
    return null
  }
}
