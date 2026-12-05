import "server-only"

import { connectedApplicationsCol } from "@/lib/db/collections"
import { canonicalBusinessHost } from "./host"

/**
 * Mirror a hostname's verified state onto the applications that live on it.
 *
 * An application inherits its hostname's proof — a claim proves the business
 * host family (apex and `www`), so a badge must never keep saying "unverified"
 * after the claim is proved, nor say "verified" after it is released or has
 * expired. `listApplications` also reads the claims directly, so an existing
 * row is truthful before this sync has run.
 */
export async function syncApplicationHostVerification(hostname: string, verified: boolean): Promise<void> {
  const canonical = canonicalBusinessHost(hostname)
  if (!canonical) return
  await (await connectedApplicationsCol()).updateMany(
    { hostname: { $in: [canonical, `www.${canonical}`] } },
    { $set: { hostVerified: verified, updatedAt: Date.now() } },
  )
}
