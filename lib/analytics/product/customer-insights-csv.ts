import { csvCell } from "./portfolio-csv"
import { CUSTOMER_CSV_PEOPLE_LIMIT } from "./customer-insights"
import type {
  CustomerInsightSegment,
  CustomerInsights,
  CustomerPerson,
  CustomerSegmentKey,
} from "./customer-insights"

const SEGMENT_FOR_FILTER: Record<Exclude<CustomerInsightSegment, "all">, CustomerSegmentKey> = {
  new: "new",
  power: "champions",
  at_risk: "slipping",
  unactivated: "unactivated",
}

function peopleFor(insights: CustomerInsights, segment: CustomerInsightSegment): CustomerPerson[] {
  if (segment === "all") {
    return (Object.keys(insights.peopleBySegment) as CustomerSegmentKey[]).flatMap(
      (key) => insights.peopleBySegment[key],
    )
  }
  return insights.peopleBySegment[SEGMENT_FOR_FILTER[segment]]
}

/** A founder can act on this list in the email or CRM tool they already use. */
export function customerInsightsCsv(insights: CustomerInsights, segment: CustomerInsightSegment): string {
  const header = [
    "person_id",
    "identity_type",
    "project_id",
    "segment",
    "first_seen",
    "last_seen",
    "days_since_last_seen",
    "sessions",
    "active_days",
    "core_actions",
    "paid",
    "revenue_minor",
    "currency",
    "risk_score",
    "top_actions",
  ].join(",")

  const rows = peopleFor(insights, segment).slice(0, CUSTOMER_CSV_PEOPLE_LIMIT).map((person) =>
    [
      csvCell(person.id),
      csvCell(person.identified ? "user_id" : "visitor_id"),
      csvCell(person.projectId),
      csvCell(person.segment),
      csvCell(new Date(person.firstSeenAt).toISOString()),
      csvCell(new Date(person.lastSeenAt).toISOString()),
      csvCell(person.lastSeenDaysAgo),
      csvCell(person.sessions),
      csvCell(person.activeDays),
      csvCell(person.coreActions),
      csvCell(person.paid ? "yes" : "no"),
      csvCell(person.revenueMinor),
      csvCell(person.currency),
      csvCell(person.riskScore),
      csvCell(person.topActions.join("|")),
    ].join(","),
  )

  return `${[header, ...rows].join("\n")}\n`
}

export function customerInsightsCsvFilename(
  insights: CustomerInsights,
  segment: CustomerInsightSegment,
): string {
  const window = insights.allTime ? "all-time" : `${insights.windowDays}d`
  return `customer-insights-${segment}-${window}.csv`
}
