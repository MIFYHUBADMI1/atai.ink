import "server-only"

import { fail, handleRouteError, ok } from "@/lib/api/respond"
import { requireUser } from "@/lib/auth/session"
import { requireWorkspace } from "@/lib/business/http"
import { AppError } from "@/lib/errors"
import { auditBusinessContribution } from "@/lib/connected-business/blog-studio"

export const dynamic = "force-dynamic"

type Params = { params: Promise<{ businessId: string; contributionId: string }> }

/**
 * GET — the content and SEO audit the admin editor runs, for the owner's own
 * draft. It reads the stored article, so unsaved edits are not audited, and it
 * never changes the post's status.
 */
export async function GET(_req: Request, { params }: Params) {
  try {
    const user = await requireUser()
    await requireWorkspace(user.id, "read")
    const { businessId, contributionId } = await params
    const report = await auditBusinessContribution({ businessId, userId: user.id, contributionId })
    return ok({ report })
  } catch (error) {
    if (error instanceof AppError && error.code === "NOT_FOUND") {
      return fail(error.code, error.message, error.status)
    }
    return handleRouteError("businesses.blog.audit", error)
  }
}
