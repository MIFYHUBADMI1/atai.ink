import { requireUser } from "@/lib/auth/session"
import { store } from "@/lib/store/store"
import { ok, fail, handleRouteError } from "@/lib/api/respond"
import { analyticsCsvResponse, buildAnalyticsCsv, buildAnalyticsPayload } from "@/lib/analytics/product/http"

/** Owner-scoped product analytics: summary, comparison, funnel, retention, timeline and CSV. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser()
    const { id } = await params
    const project = await store.getProject(id)
    if (!project || project.userId !== user.id) return fail("UNAUTHORIZED_PROJECT_ACCESS", "We couldn't find this project.", 404)

    const url = new URL(request.url)
    if (url.searchParams.get("format") === "csv") {
      return analyticsCsvResponse(await buildAnalyticsCsv(id, url), id)
    }
    return ok(await buildAnalyticsPayload(id, url))
  } catch (error) {
    return handleRouteError("api.projects.analytics", error)
  }
}
