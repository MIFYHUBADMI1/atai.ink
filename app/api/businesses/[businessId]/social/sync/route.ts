import "server-only"

import { handleRouteError, ok } from "@/lib/api/respond"
import { requireUser } from "@/lib/auth/session"
import { actorOf, requireWorkspace } from "@/lib/business/http"
import { resolveBusinessSocialScope } from "@/lib/connected-business/social-scope"
import { socialErrorResponse } from "@/lib/social/http"
import { socialWorkspaceSnapshot, syncSocialAccounts } from "@/lib/social/service"

export const maxDuration = 60

export async function POST(_req: Request, { params }: { params: Promise<{ businessId: string }> }) {
  try {
    const user = await requireUser()
    await requireWorkspace(user.id, "read")
    const { businessId } = await params
    const scope = await resolveBusinessSocialScope({
      businessId,
      actor: actorOf(user),
      permission: "growth.read",
    })
    await syncSocialAccounts(scope)
    return ok(await socialWorkspaceSnapshot(scope))
  } catch (error) {
    return socialErrorResponse(error) ?? handleRouteError("businesses.social.sync", error)
  }
}
