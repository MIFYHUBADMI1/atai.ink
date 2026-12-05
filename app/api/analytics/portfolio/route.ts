import { requireUser } from "@/lib/auth/session"
import { fail, handleRouteError, ok } from "@/lib/api/respond"
import { authorizeBI, entitlementDenial } from "@/lib/billing/entitlements/require"
import { listAnalyticsApplications } from "@/lib/analytics/product/portfolio-applications"
import { portfolioAnalyticsCsv } from "@/lib/analytics/product/portfolio-csv"
import { parseAnalyticsWindow, parseRetention } from "@/lib/analytics/product/page-params"
import { getPortfolioAnalyticsBundle } from "@/lib/analytics/product/service"
import { parseFunnelSteps } from "@/lib/analytics/product/http"

export const dynamic = "force-dynamic"

/**
 * Portfolio analytics for the signed-in account.
 *
 * The page's first paint is server-rendered; this endpoint is the live check
 * and the CSV export. Both resolve the same application list, so a poll can
 * never describe a different portfolio than the table.
 *
 * `compare=1` is opt-in because it doubles the event read. The live poll does
 * not ask for it; the initial server render owns the deltas.
 */
export async function GET(req: Request) {
  try {
    const user = await requireUser()
    // Analytics is a business-intelligence feature (Starter+).
    const denied = entitlementDenial(await authorizeBI(user.id))
    if (denied) return fail(denied.code, denied.message, 402)
    const url = new URL(req.url)
    const windowDays = parseAnalyticsWindow(url.searchParams.get("windowDays"))
    const applications = await listAnalyticsApplications(user.id)
    const compare = url.searchParams.get("compare") === "1"
    const retention = parseRetention(url.searchParams.get("retention"))
    const timelineLimit = Math.max(1, Math.min(25, Number(url.searchParams.get("timeline") ?? 12) || 12))
    const scope = url.searchParams.get("scope") === "visitor" ? "visitor" : "session"
    const funnelSteps = parseFunnelSteps(url.searchParams.get("funnel")) ?? undefined

    const bundle = await getPortfolioAnalyticsBundle(applications.projectIds, {
      windowDays,
      compare,
      funnelSteps,
      retention,
      timelineLimit,
      scope,
    })

    if (url.searchParams.get("format") === "csv") {
      const csv = portfolioAnalyticsCsv(bundle, applications.applications)
      return new Response(csv, {
        headers: {
          "content-type": "text/csv; charset=utf-8",
          "content-disposition": `attachment; filename="atai-portfolio-analytics-${bundle.windowDays}d.csv"`,
          "cache-control": "no-store",
        },
      })
    }

    return ok({
      summary: bundle.summary,
      comparison: bundle.comparison,
      byProject: bundle.byProject,
      funnel: bundle.funnel,
      retention: bundle.retention,
      timeline: bundle.timeline,
      sampled: bundle.sampled,
      windowDays: bundle.windowDays,
      projectsWithData: bundle.projectsWithData,
      applications: applications.applications,
      truncated: applications.truncated,
    })
  } catch (error) {
    return handleRouteError("api.analytics.portfolio.get", error)
  }
}
