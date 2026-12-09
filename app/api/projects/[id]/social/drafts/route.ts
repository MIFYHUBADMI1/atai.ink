import "server-only"

import { handleRouteError, ok } from "@/lib/api/respond"
import { requireUser } from "@/lib/auth/session"
import { resolveProjectSocialScope } from "@/lib/social/project-scope"
import { listSocialDrafts } from "@/lib/social/service"

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser()
    const { id } = await params
    const scope = await resolveProjectSocialScope({ projectId: id, userId: user.id })
    return ok({ drafts: await listSocialDrafts(scope) })
  } catch (error) {
    return handleRouteError("projects.social.drafts", error)
  }
}
