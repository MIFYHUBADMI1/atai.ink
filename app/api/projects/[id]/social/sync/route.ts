import "server-only"

import { handleRouteError, ok } from "@/lib/api/respond"
import { requireUser } from "@/lib/auth/session"
import { socialErrorResponse } from "@/lib/social/http"
import { resolveProjectSocialScope } from "@/lib/social/project-scope"
import { socialWorkspaceSnapshot, syncSocialAccounts } from "@/lib/social/service"

export const maxDuration = 60

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser()
    const { id } = await params
    const scope = await resolveProjectSocialScope({ projectId: id, userId: user.id })
    await syncSocialAccounts(scope)
    return ok(await socialWorkspaceSnapshot(scope))
  } catch (error) {
    return socialErrorResponse(error) ?? handleRouteError("projects.social.sync", error)
  }
}
