import { fail, handleRouteError } from "@/lib/api/respond"
import { requireUser } from "@/lib/auth/session"
import { actorOf, requireWorkspace } from "@/lib/business/http"
import { resolveBusinessAnchorProject } from "@/lib/connected-business/anchor"
import { customerInsightsResponse } from "@/lib/analytics/product/customer-insights-http"
import {
  authorizeBI,
  authorizeCustomerInsights,
  entitlementDenial,
} from "@/lib/billing/entitlements/require"

export const dynamic = "force-dynamic"

/** Customer insights for one connected business, addressed without its anchor project id. */
export async function GET(request: Request, { params }: { params: Promise<{ businessId: string }> }) {
  try {
    const user = await requireUser()
    await requireWorkspace(user.id, "read")
    const { businessId } = await params
    const { project, ownerId } = await resolveBusinessAnchorProject({
      businessId,
      actor: actorOf(user),
      permission: "growth.read",
    })

    const biDenied = entitlementDenial(await authorizeBI(ownerId))
    if (biDenied) return fail(biDenied.code, biDenied.message, 402)
    const denied = entitlementDenial(await authorizeCustomerInsights(ownerId))
    if (denied) return fail(denied.code, denied.message, 402)

    return customerInsightsResponse([project.id], request)
  } catch (error) {
    if (error instanceof Error && /NOT_FOUND|BUSINESS_NOT_FOUND/.test(error.message)) {
      return fail("NOT_FOUND", "We couldn't find this business.", 404)
    }
    return handleRouteError("api.businesses.customer-insights", error)
  }
}
