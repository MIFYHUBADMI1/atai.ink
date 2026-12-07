import { revalidateTag } from "next/cache"

/** One tag for every customer-facing catalog surface. */
export const CUSTOMER_CATALOG_TAG = "billing:catalog"

/**
 * Invalidate the cached customer catalog. Called after a catalog write so a
 * published or archived product is reflected on the next read instead of
 * waiting for the cache lifetime to expire.
 *
 * `revalidateTag` requires a request/static-generation store. A script or a
 * test can call the write path outside one, where the tag is already moot, so
 * the failure is swallowed rather than turning a successful admin write into
 * an error.
 */
export function revalidateCustomerCatalog(): void {
  try {
    revalidateTag(CUSTOMER_CATALOG_TAG, "max")
  } catch {
    // Outside a request scope: there is no cached entry to invalidate.
  }
}
