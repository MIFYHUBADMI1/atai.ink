import "server-only"

import { fail, handleRouteError, ok } from "@/lib/api/respond"
import { readJsonBody } from "@/lib/api/request-body"
import { requireUser } from "@/lib/auth/session"
import { actorOf, requireWorkspace } from "@/lib/business/http"
import { resolveBusinessSocialScope } from "@/lib/connected-business/social-scope"
import { socialErrorResponse } from "@/lib/social/http"
import { SocialPostPatchSchema } from "@/lib/social/schemas"
import { cancelSocialPost, updateSocialPost } from "@/lib/social/service"

export const maxDuration = 60

export async function PATCH(req: Request, { params }: { params: Promise<{ businessId: string; postId: string }> }) {
  try {
    const user = await requireUser()
    await requireWorkspace(user.id, "write")
    const { businessId, postId } = await params
    const body = await readJsonBody(req, 64_000)
    const parsed = SocialPostPatchSchema.safeParse(body)
    if (!parsed.success) return fail("VALIDATION", parsed.error.issues[0]?.message ?? "Check the post.", 422)

    const scope = await resolveBusinessSocialScope({
      businessId,
      actor: actorOf(user),
      permission: "growth.publish",
    })
    const post = await updateSocialPost(scope, postId, {
      caption: parsed.data.caption,
      platforms: parsed.data.platforms,
      overrides: parsed.data.overrides as never,
      settings: parsed.data.settings as never,
      mediaUrls: parsed.data.mediaUrls,
    })
    return ok({ post })
  } catch (error) {
    return socialErrorResponse(error) ?? handleRouteError("businesses.social.posts.patch", error)
  }
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ businessId: string; postId: string }> }) {
  try {
    const user = await requireUser()
    await requireWorkspace(user.id, "write")
    const { businessId, postId } = await params
    const scope = await resolveBusinessSocialScope({
      businessId,
      actor: actorOf(user),
      permission: "growth.publish",
    })
    const post = await cancelSocialPost(scope, postId)
    return ok({ post })
  } catch (error) {
    return socialErrorResponse(error) ?? handleRouteError("businesses.social.posts.delete", error)
  }
}
