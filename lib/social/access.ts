import "server-only"

import { authorizeSocialPublish, entitlementDenial } from "@/lib/billing/entitlements/require"

/** Plan gate for connect/schedule/publish. Reads and disconnect deliberately bypass it. */
export async function socialPublishDenial(ownerId: string): Promise<{ code: string; message: string } | null> {
  return entitlementDenial(await authorizeSocialPublish(ownerId))
}
