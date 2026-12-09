import "server-only"

import { createHash } from "crypto"

/**
 * Social publishing rollout. The hard switch wins; otherwise a deterministic
 * cohort hash keeps the same founder in or out across requests.
 */
export function isSocialPublishingEnabledForUser(userId: string): boolean {
  const hard = process.env.SOCIAL_PUBLISHING_ENABLED
  if (hard === "false" || hard === "0") return false
  if (hard === "true" || hard === "1") return true

  const raw = process.env.SOCIAL_PUBLISHING_ROLLOUT_PERCENT
  if (raw === undefined) return true
  const parsed = Number.parseInt(raw, 10)
  const percent = Number.isFinite(parsed) ? Math.min(100, Math.max(0, parsed)) : 0
  if (percent >= 100) return true
  if (percent <= 0) return false

  const bucket = createHash("sha256").update(`social-publishing:${userId}`).digest().readUInt32BE(0) % 100
  return bucket < percent
}
