import "server-only"

import { z } from "zod"

import { fail, handleRouteError, ok } from "@/lib/api/respond"
import { readJsonBody } from "@/lib/api/request-body"
import { requireAdmin } from "@/lib/auth/session"
import { AppError } from "@/lib/errors"
import { reviewContribution } from "@/lib/connected-business/blog-studio"

const reviewSchema = z.object({
  action: z.enum(["approve", "reject"]),
  note: z.string().trim().max(2000).optional(),
})

/**
 * PATCH /api/admin/blog/contributions/[contributionId]
 *
 * Approve publishes through the one publish path; reject returns the post to
 * the founder's draft with a reason and never deletes it.
 */
export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ contributionId: string }> },
) {
  try {
    const admin = await requireAdmin()
    const { contributionId } = await params
    const body = await readJsonBody(req, 10_000)
    const parsed = reviewSchema.safeParse(body)
    if (!parsed.success) {
      return fail("VALIDATION", parsed.error.issues[0]?.message ?? "Check the review action.", 422)
    }
    const result = await reviewContribution({
      contributionId,
      adminId: admin.id,
      action: parsed.data.action,
      note: parsed.data.note,
    })
    return ok(result)
  } catch (error) {
    if (error instanceof AppError && (error.code === "VALIDATION" || error.code === "NOT_FOUND")) {
      return fail(error.code, error.message, error.status)
    }
    return handleRouteError("api.admin.blog.contributions.patch", error)
  }
}
