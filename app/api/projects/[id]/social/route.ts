import "server-only"

import { handleRouteError, ok } from "@/lib/api/respond"
import { requireUser } from "@/lib/auth/session"
import { socialWorkspaceSnapshot } from "@/lib/social/service"
import { resolveProjectSocialScope } from "@/lib/social/project-scope"

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser()
    const { id } = await params
    const scope = await resolveProjectSocialScope({ projectId: id, userId: user.id })
    return ok(await socialWorkspaceSnapshot(scope))
  } catch (error) {
    return handleRouteError("projects.social.get", error)
  }
}
