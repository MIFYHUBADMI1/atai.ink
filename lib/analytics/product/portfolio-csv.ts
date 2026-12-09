import type { PortfolioProjectAnalytics } from "./portfolio-types"
import { emptyProductSummary, type ProductSummary } from "./summary"

export interface PortfolioCsvInput {
  summary: ProductSummary
  byProject: PortfolioProjectAnalytics[]
  windowDays: number
}

export interface PortfolioCsvApplication {
  projectId: string
  name: string
  kind: "business" | "project"
}

export function csvCell(value: string | number | null | undefined): string {
  let text = value === null || value === undefined ? "" : String(value)
  // Spreadsheet formula injection: an application name is founder-controlled.
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(text)) text = `'${text}`
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

function revenueCell(summary: ProductSummary): string {
  if (summary.revenue.totalMinor !== undefined && summary.revenue.currency) {
    return `${summary.revenue.totalMinor} ${summary.revenue.currency}`
  }
  return summary.revenue.byCurrency.map((row) => `${row.totalMinor} ${row.currency}`).join("|")
}

function lastEventCell(summary: ProductSummary): string {
  return summary.lastEventAt ? new Date(summary.lastEventAt).toISOString() : ""
}

function row(
  name: string,
  kind: string,
  projectId: string,
  summary: ProductSummary,
): string {
  return [
    csvCell(name),
    csvCell(kind),
    csvCell(projectId),
    csvCell(summary.sessions),
    csvCell(summary.visitors),
    csvCell(summary.pageViews),
    csvCell(summary.totalEvents),
    csvCell(Math.round(summary.bounceRate * 100)),
    csvCell(Math.round(summary.conversionRate * 10_000) / 100),
    csvCell(revenueCell(summary)),
    csvCell(lastEventCell(summary)),
    csvCell(summary.sampled ? "yes" : "no"),
  ].join(",")
}

/**
 * A portfolio CSV a founder can open in a spreadsheet.
 *
 * The first row is the aggregate, then one row per application, sorted by
 * visits. Applications with no events are included as zeros so the export
 * matches the table rather than silently omitting them.
 */
export function portfolioAnalyticsCsv(
  input: PortfolioCsvInput,
  applications: PortfolioCsvApplication[],
): string {
  const byProject = new Map(input.byProject.map((row) => [row.projectId, row.current]))
  const sorted = [...applications].sort((a, b) => {
    const aSessions = byProject.get(a.projectId)?.sessions ?? 0
    const bSessions = byProject.get(b.projectId)?.sessions ?? 0
    if (bSessions !== aSessions) return bSessions - aSessions
    return a.name.localeCompare(b.name)
  })

  const header = [
    "application",
    "type",
    "project_id",
    "sessions",
    "visitors",
    "page_views",
    "total_events",
    "bounce_rate_pct",
    "conversion_rate_pct",
    "revenue_minor",
    "last_event_at",
    "sampled",
  ].join(",")

  const lines = [header, row("All applications", "portfolio", "", input.summary)]
  for (const application of sorted) {
    const summary = byProject.get(application.projectId)
    if (!summary) {
      lines.push(
        row(
          application.name,
          application.kind,
          application.projectId,
          { ...emptyProductSummary(input.windowDays), sampled: input.summary.sampled },
        ),
      )
      continue
    }
    lines.push(row(application.name, application.kind, application.projectId, summary))
  }

  return `${lines.join("\n")}\n`
}
