import "server-only"

import { fail, handleRouteError, ok } from "@/lib/api/respond"
import { requireUser } from "@/lib/auth/session"
import { requireWorkspace } from "@/lib/business/http"
import { AppError } from "@/lib/errors"
import { submitBusinessContribution } from "@/lib/connected-business/blog-studio"

/**
 * POST — submit a post for editorial review.
 *
 * The route only carries the request: the credit is spent in the service, in
 * the same guarded write that spends it, so two tabs cannot spend one credit.
 */
export async function POST(
  _req: Request,
  { params }: { params: Promise<{ businessId: string; contributionId: string }> },
) {
  try {
    const user = await requireUser()
    await requireWorkspace(user.id, "write")
    const { businessId, contributionId } = await params
    const contribution = await submitBusinessContribution({ businessId, userId: user.id, contributionId })
    return ok({ contribution })
  } catch (error) {
    if (error instanceof AppError && (error.code === "VALIDATION" || error.code === "NOT_FOUND")) {
      return fail(error.code, error.message, error.status)
    }
    return handleRouteError("businesses.blog.submit", error)
  }
}
