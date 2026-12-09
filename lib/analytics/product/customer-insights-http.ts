import { fail, ok } from "@/lib/api/respond"
import {
  CUSTOMER_CSV_PEOPLE_LIMIT,
  parseCustomerInsightSegment,
  parseCustomerInsightWindow,
} from "./customer-insights"
import { customerInsightsCsv, customerInsightsCsvFilename } from "./customer-insights-csv"
import { getCustomerInsights, getCustomerPersonTimeline } from "./customer-insights-service"

/**
 * One HTTP surface for the portfolio and business routes. Authorization and
 * project resolution stay in the route; this helper only reads the query and
 * shapes the answer.
 */
export async function customerInsightsResponse(projectIds: string[], request: Request): Promise<Response> {
  const url = new URL(request.url)
  const window = parseCustomerInsightWindow(url.searchParams.get("window"))
  const personKey = url.searchParams.get("personKey")

  if (personKey) {
    if (personKey.length > 300) return fail("VALIDATION", "That person reference is not valid.", 400)
    const timeline = await getCustomerPersonTimeline(projectIds, personKey, { window })
    if (!timeline) return fail("CUSTOMER_NOT_FOUND", "We couldn't find that person in this window.", 404)
    return ok(timeline)
  }

  if (url.searchParams.get("format") === "csv") {
    const segment = parseCustomerInsightSegment(url.searchParams.get("segment"))
    const insights = await getCustomerInsights(projectIds, {
      window,
      personLimit: CUSTOMER_CSV_PEOPLE_LIMIT,
    })
    const csv = customerInsightsCsv(insights, segment)
    return new Response(csv, {
      status: 200,
      headers: {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": `attachment; filename="${customerInsightsCsvFilename(insights, segment)}"`,
        "cache-control": "no-store",
      },
    })
  }

  return ok(await getCustomerInsights(projectIds, { window }))
}
