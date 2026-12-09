import "server-only"

import { authorizeMarketingStudio, entitlementDenial } from "@/lib/billing/entitlements/require"

/**
 * The Marketing Studio plan gate.
 *
 * The Studio has its own deployment flag and its own credit price; the plan is
 * a third, independent check. A plan without `marketing.content` must be
 * refused by the API even when the flag is on and the founder has credits.
 *
 * @module lib/marketing/studio/access
 */
export async function marketingStudioDenial(
  userId: string,
): Promise<{ code: string; message: string } | null> {
  return entitlementDenial(await authorizeMarketingStudio(userId))
}
