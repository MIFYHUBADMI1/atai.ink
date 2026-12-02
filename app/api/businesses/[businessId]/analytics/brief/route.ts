import "server-only"

import { fail, handleRouteError } from "@/lib/api/respond"
import { getProductAnalytics } from "@/lib/analytics/product/service"
import { requireUser } from "@/lib/auth/session"
import { actorOf, requireWorkspace } from "@/lib/business/http"
import { getBusiness } from "@/lib/business/service"
import {
  buildAnalyticsTeamGrounding,
  buildAnalyticsFixBriefFilename,
} from "@/lib/connected-business/analytics-team"
import { resolveBusinessAnchorProject, verifiedHostnameForBusiness } from "@/lib/connected-business/anchor"

/**
 * GET /api/businesses/[businessId]/analytics/brief?windowDays=30
 *
 * The fix brief as a download, built from the same snapshot the Analytics Team
 * quotes, so a link the model writes and the file the founder gets describe
 * the same window. Business-addressed (membership via the anchor), never the
 * anchor project id.
 */

export const runtime = "nodejs"

export async function GET(request: Request, { params }: { params: Promise<{ businessId: string }> }) {
  try {
    const user = await requireUser()
    await requireWorkspace(user.id, "read")
    const { businessId } = await params
    const actor = actorOf(user)

    const [{ project }, business] = await Promise.all([
      resolveBusinessAnchorProject({ businessId, actor, permission: "growth.read" }),
      getBusiness({ businessId, actor }),
    ])

    const url = new URL(request.url)
    const windowDays = Math.max(1, Math.min(90, Number(url.searchParams.get("windowDays") ?? 30) || 30))

    const [summary, verifiedHost] = await Promise.all([
      getProductAnalytics(project.id, windowDays, Date.now(), {}),
      verifiedHostnameForBusiness(businessId),
    ])
    const hostname = verifiedHost || project.intake?.website?.url || project.sourceUrl || null

    const grounding = buildAnalyticsTeamGrounding({
      businessName: business.name,
      hostname,
      windowDays,
      summary,
    })
    const filename = buildAnalyticsFixBriefFilename(hostname)

    return new Response(grounding.brief, {
      headers: {
        "content-type": "text/markdown; charset=utf-8",
        "content-disposition": `attachment; filename="${filename}"`,
        "cache-control": "no-store",
      },
    })
  } catch (e) {
    if (e instanceof Error && /NOT_FOUND|BUSINESS_NOT_FOUND/.test(e.message)) {
      return fail("NOT_FOUND", "We couldn't find this business.", 404)
    }
    return handleRouteError("api.businesses.analytics.brief", e)
  }
}
