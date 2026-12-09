import "server-only"

import { fail, handleRouteError, ok } from "@/lib/api/respond"
import { requireUser } from "@/lib/auth/session"
import { checkRateLimit } from "@/lib/auth/rate-limit"
import { actorOf, requireWorkspace } from "@/lib/business/http"
import { deleteKnowledgeDocument } from "@/lib/connected-business/knowledge/service"

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ businessId: string; documentId: string }> },
) {
  try {
    const user = await requireUser()
    await requireWorkspace(user.id, "write")
    const { businessId, documentId } = await params
    if (!documentId || documentId.length > 100) return fail("VALIDATION", "Choose a document to remove.", 422)
    await checkRateLimit({ action: "knowledge_delete", identifier: user.id, limit: 60, windowMs: 60 * 60 * 1000 })
    return ok(
      await deleteKnowledgeDocument({
        businessId,
        actor: actorOf(user),
        userId: user.id,
        documentId,
      }),
    )
  } catch (error) {
    return handleRouteError("api.businesses.knowledge.documents.delete", error)
  }
}
