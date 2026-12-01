import "server-only"

import { fail, handleRouteError, ok } from "@/lib/api/respond"
import { requireUser } from "@/lib/auth/session"
import { actorOf, requireWorkspace } from "@/lib/business/http"
import { resolveBusinessAnchorProject } from "@/lib/connected-business/anchor"
import { analyticsCsvResponse, buildAnalyticsCsv, buildAnalyticsPayload } from "@/lib/analytics/product/http"

/**
 * Product analytics for a connected business.
 *
 * Business-addressed so the anchor project id never reaches the browser. The
 * member is authorised by membership (`growth.read`); the rows belong to the
 * owning account, which is why the anchor returns both.
 */
export async function GET(request: Request, { params }: { params: Promise<{ businessId: string }> }) {
  try {
    const user = await requireUser()
    await requireWorkspace(user.id, "read")
    const { businessId } = await params
    const { project } = await resolveBusinessAnchorProject({
      businessId,
      actor: actorOf(user),
      permission: "growth.read",
    })

    const url = new URL(request.url)
    if (url.searchParams.get("format") === "csv") {
      return analyticsCsvResponse(await buildAnalyticsCsv(project.id, url), businessId)
    }
    return ok(await buildAnalyticsPayload(project.id, url))
  } catch (e) {
    if (e instanceof Error && /NOT_FOUND|BUSINESS_NOT_FOUND/.test(e.message)) {
      return fail("NOT_FOUND", "We couldn't find this business.", 404)
    }
    return handleRouteError("api.businesses.analytics", e)
  }
}
