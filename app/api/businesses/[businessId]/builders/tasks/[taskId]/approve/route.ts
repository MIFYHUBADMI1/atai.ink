import "server-only"

import { after } from "next/server"
import { fail, handleRouteError, ok } from "@/lib/api/respond"
import { requireUser } from "@/lib/auth/session"
import { actorOf, requireWorkspace } from "@/lib/business/http"
import { BuilderProviderError } from "@/lib/connected-business/builders/providers"
import { approveImplementationTask, processBuilderDispatchJobs } from "@/lib/connected-business/builders/service"

export async function POST(_req: Request, { params }: { params: Promise<{ businessId: string; taskId: string }> }) {
  try {
    const user = await requireUser()
    await requireWorkspace(user.id, "write")
    const { businessId, taskId } = await params
    const task = await approveImplementationTask({ businessId, taskId, actor: actorOf(user) })
    if (task.status === "dispatching") after(() => processBuilderDispatchJobs({ limit: 2 }))
    return ok({ task })
  } catch (error) {
    if (error instanceof BuilderProviderError) return fail(error.code, error.message, error.status)
    return handleRouteError("api.businesses.builders.tasks.approve", error)
  }
}
