import "server-only"

import { fail, handleRouteError, ok } from "@/lib/api/respond"
import { requireUser } from "@/lib/auth/session"
import { actorOf, requireWorkspace } from "@/lib/business/http"
import { BuilderProviderError } from "@/lib/connected-business/builders/providers"
import { refreshImplementationTask } from "@/lib/connected-business/builders/service"

export async function GET(_req: Request, { params }: { params: Promise<{ businessId: string; taskId: string }> }) {
  try {
    const user = await requireUser()
    await requireWorkspace(user.id, "read")
    const { businessId, taskId } = await params
    return ok({ task: await refreshImplementationTask({ businessId, taskId, actor: actorOf(user) }) })
  } catch (error) {
    if (error instanceof BuilderProviderError) return fail(error.code, error.message, error.status)
    return handleRouteError("api.businesses.builders.tasks.get", error)
  }
}
