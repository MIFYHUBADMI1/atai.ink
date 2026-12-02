import "server-only"

import { handleRouteError, ok } from "@/lib/api/respond"
import { requireAdmin } from "@/lib/auth/session"
import { reviewQueue } from "@/lib/connected-business/blog-studio"

export const dynamic = "force-dynamic"

/** GET /api/admin/blog/contributions — the posts waiting for an editor. */
export async function GET() {
  try {
    await requireAdmin()
    return ok({ queue: await reviewQueue() })
  } catch (error) {
    return handleRouteError("api.admin.blog.contributions.get", error)
  }
}
