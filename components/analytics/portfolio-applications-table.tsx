import Link from "next/link"
import { ArrowUpRight, Layers } from "lucide-react"

import { Chip, SectionCard } from "@/components/connected-business/page-ui"
import type { ProductComparison, ProductComparisonMetric } from "@/lib/analytics/product/insights"
import { emptyProductSummary, type ProductSummary } from "@/lib/analytics/product/summary"
import type { PortfolioApplication, PortfolioProjectAnalytics } from "@/lib/analytics/product/portfolio-types"
import { formatCompactMoney, formatCompactNumber } from "@/lib/client/format"

function percent(value: number): string {
  return `${Math.round(value * 1000) / 10}%`
}

function money(summary: ProductSummary): string {
  if (summary.revenue.totalMinor !== undefined && summary.revenue.currency) {
    return formatCompactMoney(summary.revenue.totalMinor, summary.revenue.currency)
  }
  if (summary.revenue.byCurrency.length > 0) {
    return summary.revenue.byCurrency
      .map((row) => formatCompactMoney(row.totalMinor, row.currency))
      .join(" · ")
  }
  return "—"
}

function count(value: number): string {
  return formatCompactNumber(value, { plus: true })
}

function lastEvent(summary: ProductSummary, missingFromSample = false): string {
  if (missingFromSample) return "Not in this sample"
  return summary.lastEventAt ? new Date(summary.lastEventAt).toISOString().slice(0, 10) : "Not reporting yet"
}

function kindLabel(kind: PortfolioApplication["kind"]): string {
  return kind === "business" ? "Connected business" : "Atai-built app"
}

function delta(metric?: ProductComparisonMetric | null): { text: string; className: string } | null {
  if (!metric) return null
  if (metric.changePct === null) {
    if (metric.current > 0 && metric.previous === 0) {
      return { text: "First data", className: "text-muted-foreground" }
    }
    if (metric.current === 0 && metric.previous === 0) return null
    return { text: "No baseline", className: "text-muted-foreground" }
  }
  if (metric.changePct === 0) return { text: "No change", className: "text-muted-foreground" }
  const positive = metric.changePct > 0
  return {
    text: `${positive ? "+" : "−"}${Math.abs(metric.changePct)}%`,
    className: positive ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400",
  }
}

/**
 * The portfolio table: one row per application, plus the aggregate.
 *
 * This is the "all businesses" view the finances page uses, translated to
 * analytics. An application with no events stays in the table with a setup
 * link — it is not silently dropped, because "no data" and "no application"
 * are different answers.
 */
export function PortfolioApplicationsTable({
  applications,
  byProject,
  summary,
  comparison,
  sampled = false,
  windowDays,
}: {
  applications: PortfolioApplication[]
  byProject: PortfolioProjectAnalytics[]
  summary: ProductSummary
  comparison?: ProductComparison | null
  sampled?: boolean
  windowDays: number
}) {
  const rows = new Map(byProject.map((row) => [row.projectId, row]))
  const empty = emptyProductSummary(windowDays)
  const sorted = [...applications].sort((a, b) => {
    const aSessions = rows.get(a.projectId)?.current.sessions ?? 0
    const bSessions = rows.get(b.projectId)?.current.sessions ?? 0
    if (bSessions !== aSessions) return bSessions - aSessions
    // Code-unit order is deterministic on the server and in the browser;
    // `localeCompare` can hydrate a different row order.
    return a.name < b.name ? -1 : a.name > b.name ? 1 : 0
  })
  const maxSessions = Math.max(summary.sessions, ...sorted.map((app) => rows.get(app.projectId)?.current.sessions ?? 0), 1)
  const aggregateDelta = delta(comparison?.sessions)

  return (
    <SectionCard
      icon={Layers}
      title="Every application"
      description={
        sampled
          ? "Each application's slice of the capped window. An application with no row here may still have older visits outside the sample; open it for its own read."
          : "Each application's slice of the window. Open one for its own analytics, browser key and setup."
      }
      actions={<Chip>{applications.length} application{applications.length === 1 ? "" : "s"}</Chip>}
    >
      {applications.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border bg-background/40 p-4 text-sm leading-6 text-muted-foreground">
          <span className="font-medium text-foreground">No applications yet.</span> Create or connect a business and
          its analytics will appear here.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-left text-xs">
            <thead className="text-muted-foreground">
              <tr className="border-b border-border">
                <th className="py-2 pr-3 font-medium">Application</th>
                <th className="py-2 pr-3 font-medium">Type</th>
                <th className="py-2 pr-3 font-medium">Visits</th>
                <th className="py-2 pr-3 font-medium">Visitors</th>
                <th className="py-2 pr-3 font-medium">Page views</th>
                <th className="py-2 pr-3 font-medium">Conversion</th>
                <th className="py-2 pr-3 font-medium">Revenue</th>
                <th className="py-2 pr-3 font-medium">Last event</th>
                <th className="py-2 font-medium">Open</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              <tr className="bg-muted/20 font-medium">
                <td className="py-2.5 pr-3">All applications</td>
                <td className="py-2.5 pr-3">
                  <Chip>Portfolio</Chip>
                </td>
                <td className="py-2.5 pr-3">
                  <span className="tabular-nums">{count(summary.sessions)}</span>
                  {aggregateDelta ? (
                    <span className={`ml-1.5 text-[10px] ${aggregateDelta.className}`}>{aggregateDelta.text}</span>
                  ) : null}
                </td>
                <td className="py-2.5 pr-3 tabular-nums">{count(summary.visitors)}</td>
                <td className="py-2.5 pr-3 tabular-nums">{count(summary.pageViews)}</td>
                <td className="py-2.5 pr-3 tabular-nums">{summary.sessions > 0 ? percent(summary.conversionRate) : "—"}</td>
                <td className="py-2.5 pr-3">{money(summary)}</td>
                <td className="py-2.5 pr-3">{lastEvent(summary)}</td>
                <td className="py-2.5 text-muted-foreground">—</td>
              </tr>
              {sorted.map((application) => {
                const row = rows.get(application.projectId)
                const current = row?.current ?? empty
                const missingFromSample = !row && sampled
                const hasData = current.totalEvents > 0
                const share = Math.max(0, Math.min(100, Math.round((current.sessions / maxSessions) * 100)))
                const change = delta(row?.comparison?.sessions)
                return (
                  <tr key={application.projectId}>
                    <td className="max-w-52 py-2.5 pr-3">
                      <Link
                        href={application.href}
                        title={application.name}
                        className="inline-flex max-w-full items-center gap-1 font-medium text-foreground hover:text-primary hover:underline"
                      >
                        <span className="truncate">{application.name}</span>
                        {current.sampled || missingFromSample ? <Chip tone="warning">sampled</Chip> : null}
                      </Link>
                    </td>
                    <td className="py-2.5 pr-3">
                      <Chip>{kindLabel(application.kind)}</Chip>
                    </td>
                    <td className="py-2.5 pr-3">
                      <div className="flex items-center gap-2">
                        <span className="w-12 shrink-0 tabular-nums">{count(current.sessions)}</span>
                        <span className="h-1.5 w-16 shrink-0 overflow-hidden rounded-full bg-muted" aria-hidden>
                          <span className="block h-full rounded-full bg-primary" style={{ width: `${share}%` }} />
                        </span>
                      </div>
                      {change ? (
                        <span className={`mt-0.5 block text-[10px] ${change.className}`}>{change.text}</span>
                      ) : null}
                    </td>
                    <td className="py-2.5 pr-3 tabular-nums">{count(current.visitors)}</td>
                    <td className="py-2.5 pr-3 tabular-nums">{count(current.pageViews)}</td>
                    <td className="py-2.5 pr-3 tabular-nums">
                      {current.sessions > 0 ? percent(current.conversionRate) : "—"}
                    </td>
                    <td className="py-2.5 pr-3">{money(current)}</td>
                    <td className="py-2.5 pr-3">{lastEvent(current, missingFromSample)}</td>
                    <td className="py-2.5">
                      {hasData || missingFromSample || Boolean(row) ? (
                        <Link
                          href={application.href}
                          className="inline-flex items-center gap-1 text-primary hover:underline"
                        >
                          Open <ArrowUpRight className="size-3" aria-hidden />
                        </Link>
                      ) : (
                        <Link
                          href={application.keysHref}
                          className="inline-flex items-center gap-1 text-muted-foreground hover:text-primary hover:underline"
                        >
                          Set up <ArrowUpRight className="size-3" aria-hidden />
                        </Link>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </SectionCard>
  )
}
