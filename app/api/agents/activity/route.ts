import { requireUser } from "@/lib/auth/session"
import { handleRouteError, ok } from "@/lib/api/respond"
import { listAgentActivity } from "@/lib/agents/service"

export async function GET(req: Request) {
  try {
    const user = await requireUser()
    const url = new URL(req.url)
    const projectId = url.searchParams.get("projectId") ?? undefined
    return ok({ activity: await listAgentActivity(user.id, projectId) })
  } catch (error) {
    return handleRouteError("api.agents.activity", error)
  }
}
