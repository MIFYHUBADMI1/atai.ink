import { logger } from "@/lib/logging/logger"
import { mongoCatalogSeedStore, type CatalogSeedStore } from "./seed"
import { revalidateCustomerCatalog } from "./revalidate"

/**
 * Mark the sellable catalog as changed. The revision invalidates the stored
 * snapshot; the tag invalidates Next's data cache. Best-effort: a successful
 * admin write must not be reported as failed because the cache could not be
 * reached.
 */
export async function bumpCustomerCatalogRevision(
  input: {
    store?: CatalogSeedStore
    now?: number
    publicationVersion?: string | null
  } = {},
): Promise<number | null> {
  try {
    const store = input.store ?? (await mongoCatalogSeedStore())
    if (!store.bumpCatalogRevision) return null
    const revision = await store.bumpCatalogRevision({
      now: input.now ?? Date.now(),
      publicationVersion: input.publicationVersion,
    })
    revalidateCustomerCatalog()
    return revision
  } catch (error) {
    logger.warn("billing.catalog.revision", "could not bump customer catalog revision", {
      message: error instanceof Error ? error.message : String(error),
    })
    return null
  }
}
