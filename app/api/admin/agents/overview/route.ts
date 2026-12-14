import "server-only"

import { requireAdmin } from "@/lib/auth/session"
import { handleRouteError, ok } from "@/lib/api/respond"
import { getAgentAdminOverview } from "@/lib/agents/admin"

/** Admin-only fleet view. Counts, ids, timings and error strings only; never a
 * prompt, report body or customer secret. */
export async function GET(req: Request) {
  try {
    await requireAdmin()
    const url = new URL(req.url)
    return ok(
      await getAgentAdminOverview({
        userId: url.searchParams.get("userId")?.trim() || undefined,
        projectId: url.searchParams.get("projectId")?.trim() || undefined,
      }),
    )
  } catch (error) {
    return handleRouteError("api.admin.agents.overview", error)
  }
}
