import "server-only"

import { fail, handleRouteError, ok } from "@/lib/api/respond"
import { requireUser } from "@/lib/auth/session"
import { socialErrorResponse } from "@/lib/social/http"
import { isSocialPlatform } from "@/lib/social/platforms"
import { resolveProjectSocialScope } from "@/lib/social/project-scope"
import { disconnectSocialAccount, toSocialAccountView } from "@/lib/social/service"

export const maxDuration = 60

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string; platform: string }> }) {
  try {
    const user = await requireUser()
    const { id, platform } = await params
    if (!isSocialPlatform(platform)) return fail("VALIDATION", "That platform is not supported.", 422)
    const scope = await resolveProjectSocialScope({ projectId: id, userId: user.id })
    const accounts = await disconnectSocialAccount(scope, platform)
    return ok({ accounts: accounts.map(toSocialAccountView) })
  } catch (error) {
    return socialErrorResponse(error) ?? handleRouteError("projects.social.accounts.delete", error)
  }
}
