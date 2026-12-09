import "server-only"

import { fail, handleRouteError, ok } from "@/lib/api/respond"
import { readJsonBody } from "@/lib/api/request-body"
import { requireUser } from "@/lib/auth/session"
import { socialErrorResponse } from "@/lib/social/http"
import { resolveProjectSocialScope } from "@/lib/social/project-scope"
import { SocialPostPatchSchema } from "@/lib/social/schemas"
import { cancelSocialPost, updateSocialPost } from "@/lib/social/service"

export const maxDuration = 60

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string; postId: string }> }) {
  try {
    const user = await requireUser()
    const { id, postId } = await params
    const body = await readJsonBody(req, 64_000)
    const parsed = SocialPostPatchSchema.safeParse(body)
    if (!parsed.success) return fail("VALIDATION", parsed.error.issues[0]?.message ?? "Check the post.", 422)

    const scope = await resolveProjectSocialScope({ projectId: id, userId: user.id })
    const post = await updateSocialPost(scope, postId, {
      caption: parsed.data.caption,
      platforms: parsed.data.platforms,
      overrides: parsed.data.overrides as never,
      settings: parsed.data.settings as never,
      mediaUrls: parsed.data.mediaUrls,
    })
    return ok({ post })
  } catch (error) {
    return socialErrorResponse(error) ?? handleRouteError("projects.social.posts.patch", error)
  }
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string; postId: string }> }) {
  try {
    const user = await requireUser()
    const { id, postId } = await params
    const scope = await resolveProjectSocialScope({ projectId: id, userId: user.id })
    return ok({ post: await cancelSocialPost(scope, postId) })
  } catch (error) {
    return socialErrorResponse(error) ?? handleRouteError("projects.social.posts.delete", error)
  }
}
