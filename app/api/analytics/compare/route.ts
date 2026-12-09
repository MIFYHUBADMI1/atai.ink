import { requireUser } from "@/lib/auth/session"
import { fail, handleRouteError, ok } from "@/lib/api/respond"
import {
  authorizeBI,
  authorizeMultiBusinessAnalytics,
  entitlementDenial,
} from "@/lib/billing/entitlements/require"
import { listAnalyticsApplications } from "@/lib/analytics/product/portfolio-applications"
import { parseAnalyticsWindow } from "@/lib/analytics/product/page-params"
import {
  MAX_COMPARISON_BUSINESSES,
  MIN_COMPARISON_BUSINESSES,
  multiBusinessComparisonCsv,
} from "@/lib/analytics/product/multi-business"
import { getMultiBusinessComparison } from "@/lib/analytics/product/service"

export const dynamic = "force-dynamic"

function selectedIds(raw: string): string[] {
  const seen = new Set<string>()
  const ids: string[] = []
  for (const part of raw.split(",")) {
    const id = part.trim()
    if (!id || seen.has(id)) continue
    seen.add(id)
    ids.push(id)
  }
  return ids
}

/**
 * Side-by-side analytics for a chosen set of businesses.
 *
 * The selection is resolved against the account's own application list, so a
 * project id from another account is a 404 rather than a read. Both BI and the
 * multi-business capability are checked before the event read; the page shows
 * the same decision and never hides a server refusal behind an empty chart.
 */
export async function GET(req: Request) {
  try {
    const user = await requireUser()
    const denied = entitlementDenial(await authorizeBI(user.id))
    if (denied) return fail(denied.code, denied.message, 402)

    const multiDenied = entitlementDenial(await authorizeMultiBusinessAnalytics(user.id))
    if (multiDenied) return fail(multiDenied.code, multiDenied.message, 402)

    const url = new URL(req.url)
    const raw = url.searchParams.getAll("projectIds").join(",")
    const ids = selectedIds(raw)
    if (ids.length < MIN_COMPARISON_BUSINESSES) {
      return fail(
        "COMPARISON_SELECTION_TOO_SMALL",
        "Choose at least two businesses to compare.",
        400,
      )
    }
    if (ids.length > MAX_COMPARISON_BUSINESSES) {
      return fail(
        "COMPARISON_SELECTION_TOO_LARGE",
        `Compare up to ${MAX_COMPARISON_BUSINESSES} businesses at a time.`,
        400,
      )
    }

    const applications = await listAnalyticsApplications(user.id)
    const allowed = new Set(applications.projectIds)
    if (ids.some((id) => !allowed.has(id))) {
      return fail(
        "ANALYTICS_APPLICATION_NOT_FOUND",
        "One of the selected businesses is not in this analytics portfolio.",
        404,
      )
    }

    const windowDays = parseAnalyticsWindow(url.searchParams.get("windowDays"))
    const comparison = await getMultiBusinessComparison(ids, { windowDays })
    const selected = applications.applications.filter((application) => ids.includes(application.projectId))

    if (url.searchParams.get("format") === "csv") {
      return new Response(multiBusinessComparisonCsv(comparison, selected), {
        headers: {
          "content-type": "text/csv; charset=utf-8",
          "content-disposition": `attachment; filename="atai-multi-business-analytics-${comparison.windowDays}d.csv"`,
          "cache-control": "no-store",
        },
      })
    }

    return ok({
      comparison,
      applications: selected,
      windowDays: comparison.windowDays,
      generatedAt: Date.now(),
    })
  } catch (error) {
    return handleRouteError("api.analytics.compare.get", error)
  }
}
