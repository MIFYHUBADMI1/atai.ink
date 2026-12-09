import "server-only"

import type { ProductEvent } from "./summary"
import {
  buildCustomerInsights,
  parseCustomerInsightWindow,
  personKeyOf,
  type CustomerInsightWindow,
  type CustomerInsights,
  type CustomerPerson,
  type CustomerPersonTimeline,
  type CustomerTimelineEvent,
} from "./customer-insights"
import { maxAnalyticsWindowDays } from "./retention"
import { readPortfolioProductEvents } from "./service"

const DAY_MS = 24 * 60 * 60 * 1000

export interface CustomerInsightsOptions {
  window?: CustomerInsightWindow
  now?: number
  personLimit?: number
}

function windowDaysFor(window: CustomerInsightWindow): number {
  return window === "all" ? maxAnalyticsWindowDays() : window
}

function personOf(insights: CustomerInsights, key: string): CustomerPerson | null {
  for (const group of Object.values(insights.peopleBySegment)) {
    const found = group.find((person) => person.key === key)
    if (found) return found
  }
  return null
}

function toTimelineEvent(event: ProductEvent): CustomerTimelineEvent {
  return {
    at: event.timestamp,
    name: event.name,
    kind: event.kind,
    path: event.path,
    label: event.element?.label,
    properties: event.properties,
    revenueMinor: event.revenueMinor,
    currency: event.currency,
  }
}

/**
 * Read a selected set of applications and build the customer report.
 *
 * The previous window is read only to answer "new vs returning". It is capped
 * at 90 days so an all-time report does not pay for a second year of events;
 * the report says how long the lookback was through `newPeople`.
 */
export async function getCustomerInsights(
  projectIds: string[],
  options: CustomerInsightsOptions = {},
): Promise<CustomerInsights> {
  const ids = [...new Set(projectIds.filter(Boolean))]
  const window = options.window ?? 30
  const windowDays = windowDaysFor(window)
  const now = options.now ?? Date.now()
  const since = now - windowDays * DAY_MS

  const [current, previous] = await Promise.all([
    readPortfolioProductEvents(ids, { range: { since, until: now } }),
    readPortfolioProductEvents(ids, {
      range: { since: since - Math.min(windowDays, 90) * DAY_MS, until: since },
    }),
  ])

  const previousPersonKeys = new Set(
    previous.rows
      .map((row) => personKeyOf(row.projectId, row.event))
      .filter((key): key is string => Boolean(key)),
  )

  return buildCustomerInsights(current.rows, {
    window,
    windowDays,
    since,
    until: now,
    sampled: current.sampled,
    previousPersonKeys,
    personLimit: options.personLimit,
  })
}

/** One person's last actions, for the timeline drawer. */
export async function getCustomerPersonTimeline(
  projectIds: string[],
  personKey: string,
  options: CustomerInsightsOptions = {},
): Promise<CustomerPersonTimeline | null> {
  const ids = [...new Set(projectIds.filter(Boolean))]
  const window = options.window ?? 30
  const windowDays = windowDaysFor(window)
  const now = options.now ?? Date.now()
  const since = now - windowDays * DAY_MS
  const read = await readPortfolioProductEvents(ids, { range: { since, until: now } })

  const rows = read.rows.filter((row) => personKeyOf(row.projectId, row.event) === personKey)
  if (rows.length === 0) return null

  const insights = buildCustomerInsights(rows, {
    window,
    windowDays,
    since,
    until: now,
    sampled: read.sampled,
    personLimit: 1,
  })
  const person = personOf(insights, personKey)
  if (!person) return null

  const events = rows
    .map((row) => row.event)
    .sort((a, b) => a.timestamp - b.timestamp)
    .slice(-20)
    .map(toTimelineEvent)

  return { person, events }
}

export { parseCustomerInsightWindow }
