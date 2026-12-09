import { fail, handleRouteError } from "@/lib/api/respond"
import { requireUser } from "@/lib/auth/session"
import { listAnalyticsApplications } from "@/lib/analytics/product/portfolio-applications"
import { customerInsightsResponse } from "@/lib/analytics/product/customer-insights-http"
import {
  authorizeBI,
  authorizeCustomerInsights,
  entitlementDenial,
} from "@/lib/billing/entitlements/require"

export const dynamic = "force-dynamic"

/**
 * Customer insights for the applications the account can see.
 *
 * The browser may narrow the set with `projectIds`; it cannot widen it. The
 * allowed list comes from the same resolver as the analytics page, so a
 * project id from another account is a 404 rather than an empty report.
 */
export async function GET(request: Request) {
  try {
    const user = await requireUser()
    const biDenied = entitlementDenial(await authorizeBI(user.id))
    if (biDenied) return fail(biDenied.code, biDenied.message, 402)
    const denied = entitlementDenial(await authorizeCustomerInsights(user.id))
    if (denied) return fail(denied.code, denied.message, 402)

    const applications = await listAnalyticsApplications(user.id)
    const url = new URL(request.url)
    const requested = url.searchParams
      .getAll("projectIds")
      .join(",")
      .split(",")
      .map((id) => id.trim())
      .filter(Boolean)

    const allowed = new Set(applications.projectIds)
    if (requested.some((id) => !allowed.has(id))) {
      return fail("UNAUTHORIZED_PROJECT_ACCESS", "We couldn't find one of those applications.", 404)
    }

    const selected = [...new Set(requested)].length > 0 ? [...new Set(requested)] : applications.projectIds
    return customerInsightsResponse(selected, request)
  } catch (error) {
    return handleRouteError("api.analytics.customer-insights", error)
  }
}
