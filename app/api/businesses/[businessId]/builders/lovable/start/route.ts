import "server-only"

import { handleRouteError, ok } from "@/lib/api/respond"
import { requireUser } from "@/lib/auth/session"
import { actorOf, requireWorkspace } from "@/lib/business/http"
import { startLovableOAuth } from "@/lib/connected-business/builders/lovable"

export async function GET(_req: Request, { params }: { params: Promise<{ businessId: string }> }) {
  try {
    const user = await requireUser()
    await requireWorkspace(user.id, "write")
    const { businessId } = await params
    return ok(await startLovableOAuth({ businessId, actor: actorOf(user) }))
  } catch (error) {
    return handleRouteError("api.businesses.builders.lovable.start", error)
  }
}
