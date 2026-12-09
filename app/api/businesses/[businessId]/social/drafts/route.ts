import "server-only"

import { handleRouteError, ok } from "@/lib/api/respond"
import { requireUser } from "@/lib/auth/session"
import { actorOf, requireWorkspace } from "@/lib/business/http"
import { resolveBusinessSocialScope } from "@/lib/connected-business/social-scope"
import { listSocialDrafts } from "@/lib/social/service"

export async function GET(_req: Request, { params }: { params: Promise<{ businessId: string }> }) {
  try {
    const user = await requireUser()
    await requireWorkspace(user.id, "read")
    const { businessId } = await params
    const scope = await resolveBusinessSocialScope({
      businessId,
      actor: actorOf(user),
      permission: "growth.read",
    })
    return ok({ drafts: await listSocialDrafts(scope) })
  } catch (error) {
    return handleRouteError("businesses.social.drafts", error)
  }
}
