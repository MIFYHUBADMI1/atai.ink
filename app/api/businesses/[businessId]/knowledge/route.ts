import "server-only"

import { handleRouteError, ok } from "@/lib/api/respond"
import { requireUser } from "@/lib/auth/session"
import { actorOf, requireWorkspace } from "@/lib/business/http"
import { getKnowledgeOverview } from "@/lib/connected-business/knowledge/service"

export const maxDuration = 60

export async function GET(_request: Request, { params }: { params: Promise<{ businessId: string }> }) {
  try {
    const user = await requireUser()
    await requireWorkspace(user.id, "read")
    const { businessId } = await params
    return ok(await getKnowledgeOverview({ businessId, actor: actorOf(user), userId: user.id }))
  } catch (error) {
    return handleRouteError("api.businesses.knowledge.get", error)
  }
}
