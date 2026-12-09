import "server-only"

import { authorizePlaybooks, entitlementDenial } from "@/lib/billing/entitlements/require"
import { logger } from "@/lib/logging/logger"

/**
 * The one playbook gate.
 *
 * Playbooks are included from Growth upward. A signed-out visitor and a plan
 * without the capability both get the same honest preview: the stage summary,
 * the outcome and the checklist count, never the full operating steps.
 *
 * @module lib/playbooks/access
 */

export interface PlaybookAccess {
  full: boolean
  signedIn: boolean
  reason?: string
}

export function playbookAccessFromCheck(
  check: Awaited<ReturnType<typeof authorizePlaybooks>>,
): PlaybookAccess {
  const denial = entitlementDenial(check)
  return denial ? { full: false, signedIn: true, reason: denial.message } : { full: true, signedIn: true }
}

export async function playbookAccessForUser(userId?: string | null): Promise<PlaybookAccess> {
  if (!userId) return { full: false, signedIn: false }
  try {
    return playbookAccessFromCheck(await authorizePlaybooks(userId))
  } catch (error) {
    logger.warn("playbooks.access", "Plan read failed; showing the preview", {
      userId,
      error: error instanceof Error ? error.message : String(error),
    })
    return {
      full: false,
      signedIn: true,
      reason: "We couldn't check your plan right now. The preview is still available.",
    }
  }
}
