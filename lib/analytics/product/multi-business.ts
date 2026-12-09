import { compareSummaries } from "./insights"
import type {
  MultiBusinessComparison,
  MultiBusinessMetric,
  PortfolioApplication,
  PortfolioProjectAnalytics,
} from "./portfolio-types"
import { csvCell } from "./portfolio-csv"
import { emptyProductSummary, type ProductSummary } from "./summary"

export const MIN_COMPARISON_BUSINESSES = 2
export const MAX_COMPARISON_BUSINESSES = 6

function metricOf(summary: ProductSummary): MultiBusinessMetric {
  const onlyCurrency = summary.revenue.byCurrency.length === 1 ? summary.revenue.byCurrency[0] : undefined
  const revenueMinor = summary.revenue.totalMinor ?? onlyCurrency?.totalMinor
  const revenueCurrency = summary.revenue.currency ?? onlyCurrency?.currency

  return {
    sessions: summary.sessions,
    visitors: summary.visitors,
    pageViews: summary.pageViews,
    totalEvents: summary.totalEvents,
    conversions: summary.uniqueConverters,
    conversionRate: summary.conversionRate,
    bounceRate: summary.bounceRate,
    medianSessionMs: summary.medianSessionMs ?? null,
    revenueMinor: revenueMinor === undefined || !revenueCurrency ? null : revenueMinor,
    revenueCurrency: revenueMinor === undefined || !revenueCurrency ? null : revenueCurrency,
    revenueCurrencies: summary.revenue.byCurrency.length,
    lastEventAt: summary.lastEventAt ?? null,
    dailySessions: summary.daily.map((day) => day.sessions),
    sampled: summary.sampled,
  }
}

function share(value: number, total: number): number {
  return total > 0 ? Math.max(0, Math.min(1, value / total)) : 0
}

/**
 * Build a comparison from summaries that were already read.
 *
 * The aggregate is the selected set's own summary, never the whole portfolio:
 * comparing three of five businesses and reporting the five-business total
 * would be a different answer. A selected application with no events stays in
 * the rows with an empty summary, because "quiet this window" is a result.
 */
export function buildMultiBusinessComparison(input: {
  projectIds: string[]
  current: ProductSummary
  previous: ProductSummary
  currentByProject: ReadonlyMap<string, ProductSummary>
  previousByProject: ReadonlyMap<string, ProductSummary>
  sampled: boolean
  since: number
  until: number
}): MultiBusinessComparison {
  const projectIds = [...new Set(input.projectIds.filter(Boolean))]
  const windowDays = input.current.windowDays
  const empty = emptyProductSummary(windowDays)

  const rows = projectIds
    .map((projectId) => {
      const current = input.currentByProject.get(projectId) ?? empty
      const previous = input.previousByProject.get(projectId) ?? empty
      return {
        projectId,
        current: metricOf(current),
        previous: metricOf(previous),
        comparison: compareSummaries(current, previous),
      }
    })
    .sort((a, b) => b.current.sessions - a.current.sessions || a.projectId.localeCompare(b.projectId))

  const totals = metricOf(input.current)
  const revenueShareComparable =
    totals.revenueMinor !== null &&
    totals.revenueMinor > 0 &&
    rows.every(
      (row) =>
        row.current.revenueMinor === null || row.current.revenueCurrency === totals.revenueCurrency,
    )

  return {
    windowDays,
    previousWindowDays: input.previous.windowDays,
    rows: rows.map((row, index) => ({
      ...row,
      rank: index + 1,
      shares: {
        sessions: share(row.current.sessions, totals.sessions),
        visitors: share(row.current.visitors, totals.visitors),
        pageViews: share(row.current.pageViews, totals.pageViews),
        revenue:
          revenueShareComparable && row.current.revenueMinor !== null
            ? share(row.current.revenueMinor, totals.revenueMinor ?? 0)
            : null,
      },
    })),
    totals,
    comparison: compareSummaries(input.current, input.previous),
    sampled: input.sampled,
    since: input.since,
    until: input.until,
    projectsWithData: rows.filter((row) => row.current.totalEvents > 0).length,
  }
}

/** Read a `compare=` selection, dropping ids the account cannot see. */
export function parseComparisonProjectIds(raw: string | null | undefined, allowed: string[]): string[] {
  const allowedSet = new Set(allowed)
  const seen = new Set<string>()
  const ids: string[] = []
  for (const part of (raw ?? "").split(",")) {
    const id = part.trim()
    if (!id || seen.has(id) || !allowedSet.has(id)) continue
    seen.add(id)
    ids.push(id)
  }
  return ids
}

/**
 * The first comparison a founder sees: the three applications with the most
 * visits this window, then the rest by name. A quiet portfolio still gets a
 * stable, deterministic selection.
 */
export function defaultComparisonProjectIds(
  applications: PortfolioApplication[],
  byProject: PortfolioProjectAnalytics[],
  limit = 3,
): string[] {
  const sessions = new Map(byProject.map((row) => [row.projectId, row.current.sessions]))
  return [...applications]
    .sort((a, b) => {
      const difference = (sessions.get(b.projectId) ?? 0) - (sessions.get(a.projectId) ?? 0)
      if (difference !== 0) return difference
      return a.name < b.name ? -1 : a.name > b.name ? 1 : 0
    })
    .slice(0, Math.max(1, Math.min(limit, MAX_COMPARISON_BUSINESSES)))
    .map((application) => application.projectId)
}

/** A spreadsheet export of exactly the businesses the founder compared. */
export function multiBusinessComparisonCsv(
  comparison: MultiBusinessComparison,
  applications: PortfolioApplication[],
): string {
  const applicationById = new Map(applications.map((application) => [application.projectId, application]))
  const header = [
    "business",
    "type",
    "project_id",
    "visits",
    "visitors",
    "page_views",
    "conversions",
    "conversion_rate_pct",
    "bounce_rate_pct",
    "revenue_minor",
    "revenue_currency",
    "median_session_ms",
    "previous_visits",
    "visits_change_pct",
    "visits_share_pct",
    "last_event_at",
    "sampled",
  ].join(",")

  const row = (
    name: string,
    kind: string,
    projectId: string,
    metric: MultiBusinessMetric,
    previousVisits: number,
    visitsChangePct: number | null,
    visitsSharePct: number | null,
  ) =>
    [
      csvCell(name),
      csvCell(kind),
      csvCell(projectId),
      csvCell(metric.sessions),
      csvCell(metric.visitors),
      csvCell(metric.pageViews),
      csvCell(metric.conversions),
      csvCell(Math.round(metric.conversionRate * 10_000) / 100),
      csvCell(Math.round(metric.bounceRate * 100)),
      csvCell(metric.revenueMinor),
      csvCell(metric.revenueCurrency),
      csvCell(metric.medianSessionMs),
      csvCell(previousVisits),
      csvCell(visitsChangePct),
      csvCell(visitsSharePct),
      csvCell(metric.lastEventAt ? new Date(metric.lastEventAt).toISOString() : ""),
      csvCell(metric.sampled ? "yes" : "no"),
    ].join(",")

  const lines = [
    header,
    row(
      "Selected businesses",
      "portfolio",
      "",
      comparison.totals,
      comparison.comparison.sessions.previous,
      comparison.comparison.sessions.changePct,
      comparison.totals.sessions > 0 ? 100 : null,
    ),
  ]

  for (const item of comparison.rows) {
    const application = applicationById.get(item.projectId)
    lines.push(
      row(
        application?.name ?? item.projectId,
        application?.kind ?? "project",
        item.projectId,
        item.current,
        item.previous.sessions,
        item.comparison.sessions.changePct,
        Math.round(item.shares.sessions * 1000) / 10,
      ),
    )
  }

  return `${lines.join("\n")}\n`
}
