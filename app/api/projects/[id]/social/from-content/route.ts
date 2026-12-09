import "server-only"

import { fail, handleRouteError, ok } from "@/lib/api/respond"
import { readJsonBody } from "@/lib/api/request-body"
import { requireUser } from "@/lib/auth/session"
import { createSocialPostFromContent } from "@/lib/social/from-content"
import { socialErrorResponse } from "@/lib/social/http"
import { resolveProjectSocialScope } from "@/lib/social/project-scope"
import { SocialPostFromContentSchema, scheduledForMs } from "@/lib/social/schemas"

export const maxDuration = 60

/** Publish a Marketing Studio creation without re-uploading its media in the browser. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser()
    const { id } = await params
    const body = await readJsonBody(req, 64_000)
    const parsed = SocialPostFromContentSchema.safeParse(body)
    if (!parsed.success) return fail("VALIDATION", parsed.error.issues[0]?.message ?? "Check the post.", 422)

    const scope = await resolveProjectSocialScope({ projectId: id, userId: user.id })
    const post = await createSocialPostFromContent(scope, {
      contentId: parsed.data.contentId,
      mode: parsed.data.mode,
      caption: parsed.data.caption,
      platforms: parsed.data.platforms,
      overrides: parsed.data.overrides as never,
      settings: parsed.data.settings as never,
      mediaUrls: parsed.data.mediaUrls,
      scheduledFor: scheduledForMs(parsed.data.scheduledFor),
      idempotencyKey: parsed.data.idempotencyKey,
    })
    if (!post) return fail("NOT_FOUND", "We couldn't find that creation.", 404)
    return ok({ post }, { status: 201 })
  } catch (error) {
    return socialErrorResponse(error) ?? handleRouteError("projects.social.from_content.post", error)
  }
}
