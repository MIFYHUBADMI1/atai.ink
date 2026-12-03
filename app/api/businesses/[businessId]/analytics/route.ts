import "server-only"

import { fail, handleRouteError, ok } from "@/lib/api/respond"
import { requireUser } from "@/lib/auth/session"
import { actorOf, requireWorkspace } from "@/lib/business/http"
import { resolveBusinessAnchorProject } from "@/lib/connected-business/anchor"
import { toPromotionImpactView } from "@/lib/connected-business/promotion-view"
import { promotionOverviewForBusiness } from "@/lib/connected-business/promotions"
import { getPromotionComparison } from "@/lib/analytics/product/service"
import { analyticsCsvResponse, buildAnalyticsCsv, buildAnalyticsPayload } from "@/lib/analytics/product/http"

/**
 * Product analytics for a connected business.
 *
 * Business-addressed so the anchor project id never reaches the browser. The
 * member is authorised by membership (`growth.read`); the rows belong to the
 * owning account, which is why the anchor returns both.
 *
 * `promotion=1` adds the impact of the business's first paid package: the
 * period since it was bought compared with the same length of time before it.
 * It is opt-in because it costs two extra reads, and the toggle that asks for
 * it is the founder's choice.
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

    const payload = await buildAnalyticsPayload(project.id, url)
    if (url.searchParams.get("promotion") === "1") {
      const overview = await promotionOverviewForBusiness(businessId)
      const first = overview.first
      if (first) {
        const impact = await getPromotionComparison(project.id, first.purchasedAt)
        payload.promotion = toPromotionImpactView(first, impact.comparison, impact.days)
      } else {
        payload.promotion = null
      }
    }
    return ok(payload)
  } catch (e) {
    if (e instanceof Error && /NOT_FOUND|BUSINESS_NOT_FOUND/.test(e.message)) {
      return fail("NOT_FOUND", "We couldn't find this business.", 404)
    }
    return handleRouteError("api.businesses.analytics", e)
  }
}
