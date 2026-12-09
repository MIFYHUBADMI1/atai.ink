import "server-only"

import { fail, handleRouteError, ok } from "@/lib/api/respond"
import { readJsonBody } from "@/lib/api/request-body"
import { requireUser } from "@/lib/auth/session"
import { actorOf, requireWorkspace } from "@/lib/business/http"
import { resolveBusinessSocialScope } from "@/lib/connected-business/social-scope"
import { socialErrorResponse } from "@/lib/social/http"
import { scheduledForMs, SocialPostSchema } from "@/lib/social/schemas"
import { createSocialPost } from "@/lib/social/service"

export const maxDuration = 60

export async function POST(req: Request, { params }: { params: Promise<{ businessId: string }> }) {
  try {
    const user = await requireUser()
    await requireWorkspace(user.id, "write")
    const { businessId } = await params
    const body = await readJsonBody(req, 64_000)
    const parsed = SocialPostSchema.safeParse(body)
    if (!parsed.success) return fail("VALIDATION", parsed.error.issues[0]?.message ?? "Check the post.", 422)

    const scope = await resolveBusinessSocialScope({
      businessId,
      actor: actorOf(user),
      permission: "growth.publish",
    })
    const post = await createSocialPost(scope, {
      mode: parsed.data.mode,
      caption: parsed.data.caption,
      platforms: parsed.data.platforms,
      overrides: parsed.data.overrides as never,
      settings: parsed.data.settings as never,
      mediaUrls: parsed.data.mediaUrls,
      scheduledFor: scheduledForMs(parsed.data.scheduledFor),
      idempotencyKey: parsed.data.idempotencyKey,
    })
    return ok({ post }, { status: 201 })
  } catch (error) {
    return socialErrorResponse(error) ?? handleRouteError("businesses.social.posts.post", error)
  }
}
