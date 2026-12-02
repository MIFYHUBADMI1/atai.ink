import "server-only"

import { fail, handleRouteError, ok } from "@/lib/api/respond"
import { readJsonBody } from "@/lib/api/request-body"
import { requireUser } from "@/lib/auth/session"
import { requireWorkspace } from "@/lib/business/http"
import { AppError } from "@/lib/errors"
import { deleteBusinessContribution, saveBusinessContribution } from "@/lib/connected-business/blog-studio"
import { customerArticleSchema } from "@/lib/blog/contributions"

type Params = { params: Promise<{ businessId: string; contributionId: string }> }

/** PATCH — save edits to a draft (or to a post an editor sent back). */
export async function PATCH(req: Request, { params }: Params) {
  try {
    const user = await requireUser()
    await requireWorkspace(user.id, "write")
    const { businessId, contributionId } = await params
    const body = await readJsonBody(req, 500_000)
    const parsed = customerArticleSchema.safeParse(body)
    if (!parsed.success) {
      return fail("VALIDATION", parsed.error.issues[0]?.message ?? "Check the post fields.", 422)
    }
    const contribution = await saveBusinessContribution({
      businessId,
      userId: user.id,
      contributionId,
      article: parsed.data,
    })
    return ok({ contribution })
  } catch (error) {
    if (error instanceof AppError && (error.code === "VALIDATION" || error.code === "NOT_FOUND")) {
      return fail(error.code, error.message, error.status)
    }
    return handleRouteError("businesses.blog.patch", error)
  }
}

/** DELETE — only a draft that has never been submitted. */
export async function DELETE(_req: Request, { params }: Params) {
  try {
    const user = await requireUser()
    await requireWorkspace(user.id, "write")
    const { businessId, contributionId } = await params
    await deleteBusinessContribution({ businessId, userId: user.id, contributionId })
    return ok({ deleted: true })
  } catch (error) {
    if (error instanceof AppError && (error.code === "VALIDATION" || error.code === "NOT_FOUND")) {
      return fail(error.code, error.message, error.status)
    }
    return handleRouteError("businesses.blog.delete", error)
  }
}
