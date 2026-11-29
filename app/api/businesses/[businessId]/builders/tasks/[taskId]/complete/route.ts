import "server-only"

import { handleRouteError, ok } from "@/lib/api/respond"
import { requireUser } from "@/lib/auth/session"
import { actorOf, requireWorkspace } from "@/lib/business/http"
import { completeImplementationTask } from "@/lib/connected-business/builders/service"

export async function POST(_req: Request, { params }: { params: Promise<{ businessId: string; taskId: string }> }) {
  try {
    const user = await requireUser()
    await requireWorkspace(user.id, "write")
    const { businessId, taskId } = await params
    return ok({ task: await completeImplementationTask({ businessId, taskId, actor: actorOf(user) }) })
  } catch (error) {
    return handleRouteError("api.businesses.builders.tasks.complete", error)
  }
}
