import { NextRequest } from "next/server"
import { requireAdmin } from "@/lib/auth/session"
import { AppError } from "@/lib/errors"
import { fail, handleRouteError, ok } from "@/lib/api/respond"
import { readJsonBody } from "@/lib/api/request-body"
import { blogPublishInputSchema } from "@/lib/blog/admin-schema"
import { setArticleStatus, toAdminView } from "@/lib/blog/store"
import { publishArticle } from "@/lib/blog/publish"

export const dynamic = "force-dynamic"

type Params = { params: Promise<{ id: string }> }

export async function POST(req: NextRequest, { params }: Params) {
  try {
    const admin = await requireAdmin()
    const { id } = await params
    const body = await readJsonBody(req, 10_000)
    const parsed = blogPublishInputSchema.safeParse(body)
    if (!parsed.success) {
      throw new AppError("VALIDATION", parsed.error.issues[0]?.message ?? "Check the publishing action.", 422)
    }
    // Publishing goes through the one publish path, so an approved customer
    // post and an admin-written article are announced and indexed the same way.
    if (parsed.data.action === "publish") {
      const published = await publishArticle(id, admin.id)
      return ok({
        item: toAdminView(published.article),
        indexing: published.indexing,
        announcement: published.announcement,
      })
    }
    const updated = await setArticleStatus(id, parsed.data.action, admin.id, parsed.data.scheduledFor)
    return ok({ item: toAdminView(updated) })
  } catch (error) {
    if (error instanceof AppError && error.code === "VALIDATION") return fail(error.code, error.message, error.status)
    return handleRouteError("api.admin.blog.status", error)
  }
}