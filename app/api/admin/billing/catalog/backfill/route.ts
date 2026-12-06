import { requireAdmin } from "@/lib/auth/session"
import { handleRouteError, ok } from "@/lib/api/respond"
import { bumpCustomerCatalogRevision } from "@/lib/billing/catalog/revision"
import { ensureCommercialCatalogSeeded } from "@/lib/billing/catalog/seed"

export const dynamic = "force-dynamic"

/**
 * Repair the catalog after an upgrade: seed a fresh database, restore missing
 * presentation copy, recompute stale checksums and create the state document.
 * Safe to run repeatedly; it only fills what is missing.
 */
export async function POST() {
  try {
    await requireAdmin()
    const report = await ensureCommercialCatalogSeeded()
    const revision = await bumpCustomerCatalogRevision()
    return ok({ report, revision })
  } catch (error) {
    return handleRouteError("api.admin.billing.catalog.backfill", error)
  }
}
