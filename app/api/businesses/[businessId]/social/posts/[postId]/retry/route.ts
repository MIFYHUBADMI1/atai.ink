import "server-only"

import { handleRouteError, ok } from "@/lib/api/respond"
import { requireUser } from "@/lib/auth/session"
import { actorOf, requireWorkspace } from "@/lib/business/http"
import { resolveBusinessSocialScope } from "@/lib/connected-business/social-scope"
import { socialErrorResponse } from "@/lib/social/http"
import { retrySocialPost } from "@/lib/social/service"

export const maxDuration = 60

export async function POST(_req: Request, { params }: { params: Promise<{ businessId: string; postId: string }> }) {
  try {
    const user = await requireUser()
    await requireWorkspace(user.id, "write")
    const { businessId, postId } = await params
    const scope = await resolveBusinessSocialScope({
      businessId,
      actor: actorOf(user),
      permission: "growth.publish",
    })
    return ok({ post: await retrySocialPost(scope, postId) })
  } catch (error) {
    return socialErrorResponse(error) ?? handleRouteError("businesses.social.posts.retry", error)
  }
}
