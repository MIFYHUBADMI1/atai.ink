import "server-only"

import { requireUser } from "@/lib/auth/session"
import { fail } from "@/lib/api/respond"
import { checkProjectOwnership } from "@/lib/runtime/ownership"
import { isStudioWorkspaceEnabled } from "@/lib/marketing/feature-flags"
import { marketingStudioDenial } from "./access"

/**
 * Shared guard for every Studio endpoint: authenticated user, verified project
 * ownership (uniform 404 — no existence leak), and the workspace flag.
 * Returns a ready-to-send failure response instead of throwing.
 */
export async function requireStudioProject(projectId: string, options: { requirePlan?: boolean } = {}) {
  const user = await requireUser()
  const ownership = await checkProjectOwnership(user.id, projectId)
  if (!ownership.ok) {
    return {
      ok: false as const,
      response: fail("UNAUTHORIZED_PROJECT_ACCESS", "We couldn't find this project.", 404),
    }
  }
  if (!isStudioWorkspaceEnabled(user.id)) {
    return {
      ok: false as const,
      response: fail("FEATURE_DISABLED", "The Marketing Studio isn't available for this account yet.", 403),
    }
  }
  if (options.requirePlan) {
    const denial = await marketingStudioDenial(user.id)
    if (denial) return { ok: false as const, response: fail("PLAN_LIMIT", denial.message, 402) }
  }
  return { ok: true as const, user }
}
