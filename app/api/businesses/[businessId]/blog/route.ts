import "server-only"

import { z } from "zod"

import { fail, handleRouteError, ok } from "@/lib/api/respond"
import { readJsonBody } from "@/lib/api/request-body"
import { requireUser } from "@/lib/auth/session"
import { actorOf, requireWorkspace } from "@/lib/business/http"
import { AppError } from "@/lib/errors"
import { blogStudioSnapshot, createBusinessContribution } from "@/lib/connected-business/blog-studio"
import { customerArticleSchema } from "@/lib/blog/contributions"

/**
 * GET  /api/businesses/[businessId]/blog — the studio's starting data.
 * POST /api/businesses/[businessId]/blog — save a new draft.
 *
 * Writing is free; the post credit is spent when the post is submitted for
 * review, which is a different route on purpose.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ businessId: string }> }) {
  try {
    const user = await requireUser()
    await requireWorkspace(user.id, "read")
    const { businessId } = await params
    return ok(await blogStudioSnapshot({ businessId, userId: user.id }))
  } catch (error) {
    return handleRouteError("businesses.blog.get", error)
  }
}

export async function POST(req: Request, { params }: { params: Promise<{ businessId: string }> }) {
  try {
    const user = await requireUser()
    await requireWorkspace(user.id, "write")
    const { businessId } = await params
    const body = await readJsonBody(req, 500_000)
    const parsed = customerArticleSchema.safeParse(body)
    if (!parsed.success) {
      return fail("VALIDATION", parsed.error.issues[0]?.message ?? "Check the post fields.", 422)
    }
    const contribution = await createBusinessContribution({
      businessId,
      userId: user.id,
      authorEmail: user.email,
      article: parsed.data,
    })
    return ok({ contribution })
  } catch (error) {
    if (error instanceof AppError && error.code === "VALIDATION") return fail(error.code, error.message, error.status)
    return handleRouteError("businesses.blog.post", error)
  }
}

/** Kept for the type of a parsed body anywhere it is needed. */
export type BusinessBlogDraftBody = z.infer<typeof customerArticleSchema>
