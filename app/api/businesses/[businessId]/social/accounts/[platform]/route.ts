import "server-only"

import { fail, handleRouteError, ok } from "@/lib/api/respond"
import { requireUser } from "@/lib/auth/session"
import { actorOf, requireWorkspace } from "@/lib/business/http"
import { resolveBusinessSocialScope } from "@/lib/connected-business/social-scope"
import { socialErrorResponse } from "@/lib/social/http"
import { isSocialPlatform } from "@/lib/social/platforms"
import { disconnectSocialAccount, toSocialAccountView } from "@/lib/social/service"

export const maxDuration = 60

export async function DELETE(_req: Request, { params }: { params: Promise<{ businessId: string; platform: string }> }) {
  try {
    const user = await requireUser()
    await requireWorkspace(user.id, "write")
    const { businessId, platform } = await params
    if (!isSocialPlatform(platform)) return fail("VALIDATION", "That platform is not supported.", 422)
    const scope = await resolveBusinessSocialScope({
      businessId,
      actor: actorOf(user),
      permission: "growth.publish",
    })
    const accounts = await disconnectSocialAccount(scope, platform)
    return ok({ accounts: accounts.map(toSocialAccountView) })
  } catch (error) {
    return socialErrorResponse(error) ?? handleRouteError("businesses.social.accounts.delete", error)
  }
}
