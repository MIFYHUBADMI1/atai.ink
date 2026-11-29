import "server-only"

import { handleRouteError, ok } from "@/lib/api/respond"
import { requireUser } from "@/lib/auth/session"
import { actorOf, requireWorkspace } from "@/lib/business/http"
import { BuilderProviderError } from "@/lib/connected-business/builders/providers"
import { listBuilderRepositories } from "@/lib/connected-business/builders/service"

export async function GET(_req: Request, { params }: { params: Promise<{ businessId: string }> }) {
  try {
    const user = await requireUser()
    await requireWorkspace(user.id, "read")
    const { businessId } = await params
    return ok({ repositories: await listBuilderRepositories({ businessId, actor: actorOf(user) }) })
  } catch (error) {
    if (error instanceof BuilderProviderError) {
      return Response.json({ error: { code: error.code, message: error.message } }, { status: error.status })
    }
    return handleRouteError("api.businesses.builders.repositories", error)
  }
}
