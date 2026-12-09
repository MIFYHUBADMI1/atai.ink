import "server-only"

import { handleRouteError, ok } from "@/lib/api/respond"
import { requireUser } from "@/lib/auth/session"
import { socialErrorResponse } from "@/lib/social/http"
import { resolveProjectSocialScope } from "@/lib/social/project-scope"
import { retrySocialPost } from "@/lib/social/service"

export const maxDuration = 60

export async function POST(_req: Request, { params }: { params: Promise<{ id: string; postId: string }> }) {
  try {
    const user = await requireUser()
    const { id, postId } = await params
    const scope = await resolveProjectSocialScope({ projectId: id, userId: user.id })
    return ok({ post: await retrySocialPost(scope, postId) })
  } catch (error) {
    return socialErrorResponse(error) ?? handleRouteError("projects.social.posts.retry", error)
  }
}
