import "server-only"

import { handleRouteError, ok } from "@/lib/api/respond"
import { requireUser } from "@/lib/auth/session"
import { actorOf, requireWorkspace } from "@/lib/business/http"
import { implementationTaskEvents } from "@/lib/connected-business/builders/service"

export async function GET(_req: Request, { params }: { params: Promise<{ businessId: string; taskId: string }> }) {
  try {
    const user = await requireUser()
    await requireWorkspace(user.id, "read")
    const { businessId, taskId } = await params
    return ok({ events: await implementationTaskEvents({ businessId, taskId, actor: actorOf(user) }) })
  } catch (error) {
    return handleRouteError("api.businesses.builders.tasks.events", error)
  }
}
