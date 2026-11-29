import "server-only"

import { fail, handleRouteError } from "@/lib/api/respond"
import { requireUser } from "@/lib/auth/session"
import { actorOf, requireWorkspace } from "@/lib/business/http"
import { resolveBusinessAnchorProject } from "@/lib/connected-business/anchor"
import { DomainServiceError, fileContentForToken, getOwnedDomain } from "@/lib/domain/service"

/**
 * Business-addressed download for the html_file verification artifact. The
 * project-addressed route already existed; the operate surface calls through
 * `/api/businesses/:id`, so without this mirror the Download button saved the
 * 404 page under the verification file's name.
 */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ businessId: string; domainId: string }> },
) {
  try {
    const user = await requireUser()
    await requireWorkspace(user.id, "read")
    const { businessId, domainId } = await params

    const { project, ownerId } = await resolveBusinessAnchorProject({
      businessId,
      actor: actorOf(user),
      permission: "apps.manage",
    })

    // Records belong to the owning account even when a member downloads them.
    const doc = await getOwnedDomain({ userId: ownerId, projectId: project.id, domainId })
    if (doc.status === "revoked" || !doc.token || !doc.fileName) {
      return fail("CHALLENGE_MISSING", "This domain needs a new verification token before it can be checked.", 409)
    }

    const html = doc.fileName.endsWith(".html")
    return new Response(fileContentForToken(doc.token, doc.fileName), {
      status: 200,
      headers: {
        "content-type": html ? "text/html; charset=utf-8" : "text/plain; charset=utf-8",
        "content-disposition": `attachment; filename="${doc.fileName}"`,
        "cache-control": "no-store",
      },
    })
  } catch (error) {
    if (error instanceof DomainServiceError) {
      return fail(error.code, error.message, error.status)
    }
    return handleRouteError("businesses.domains.file", error)
  }
}
