import Link from "next/link"
import {
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  Check,
  Download,
  Layers,
  Plus,
  RefreshCw,
  Scale,
} from "lucide-react"

import { ANALYTICS_CHART_COLORS, KpiBarSparkline } from "@/components/connected-business/analytics-charts"
import { Chip, SectionCard, StatTile } from "@/components/connected-business/page-ui"
import { buttonVariants } from "@/components/ui/button"
import type { ProductComparisonMetric } from "@/lib/analytics/product/insights"
import type {
  MultiBusinessComparison,
  MultiBusinessComparisonRow,
  MultiBusinessMetric,
  PortfolioApplication,
} from "@/lib/analytics/product/portfolio-types"
import {
  MAX_COMPARISON_BUSINESSES,
  MIN_COMPARISON_BUSINESSES,
} from "@/lib/analytics/product/multi-business"
import { formatNumber } from "@/lib/client/format"
import { cn } from "@/lib/utils"

function percent(value: number): string {
  return `${Math.round(value * 1000) / 10}%`
}

function money(metric: MultiBusinessMetric): string {
  if (metric.revenueMinor === null || !metric.revenueCurrency) {
    return metric.revenueCurrencies > 1 ? "Mixed" : "—"
  }
  return `${(metric.revenueMinor / 100).toFixed(2)} ${metric.revenueCurrency}`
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

interface Signal {
  label: string
  value: string
  detail: string
}

function signalsFor(data: MultiBusinessComparison, applicationById: Map<string, PortfolioApplication>): Signal[] {
  const nameOf = (row: MultiBusinessComparisonRow) =>
    applicationById.get(row.projectId)?.name ?? row.projectId
  const signals: Signal[] = []
  const withVisits = data.rows.filter((row) => row.current.sessions > 0)

  if (withVisits.length > 0) {
    const top = withVisits[0]
    const tied = withVisits.filter((row) => row.current.sessions === top.current.sessions)
    signals.push(
      tied.length === 1
        ? {
            label: "Most visits",
            value: nameOf(top),
            detail: `${formatNumber(top.current.sessions)} visits · ${percent(top.shares.sessions)} of selected`,
          }
        : {
            label: "Top visits",
            value: `${tied.length} businesses`,
            detail: `${formatNumber(top.current.sessions)} visits each`,
          },
    )
  }

  const conversionRows = withVisits.filter((row) => row.current.sessions >= 3)
  if (conversionRows.length > 0) {
    const best = [...conversionRows].sort(
      (a, b) => b.current.conversionRate - a.current.conversionRate,
    )[0]
    if (best.current.conversionRate > 0) {
      signals.push({
        label: "Best conversion",
        value: nameOf(best),
        detail: `${percent(best.current.conversionRate)} · ${formatNumber(best.current.sessions)} visits`,
      })
    }
  }

  const changeRows = data.rows
    .map((row) => ({ row, change: row.comparison.sessions.changePct }))
    .filter((entry): entry is { row: MultiBusinessComparisonRow; change: number } => entry.change !== null)
  if (changeRows.length > 0) {
    const biggest = [...changeRows].sort((a, b) => Math.abs(b.change) - Math.abs(a.change))[0]
    if (Math.abs(biggest.change) >= 1) {
      signals.push({
        label: "Biggest change",
        value: nameOf(biggest.row),
        detail: `${biggest.change > 0 ? "+" : "−"}${Math.abs(biggest.change)}% · ${formatNumber(
          biggest.row.previous.sessions,
        )} → ${formatNumber(biggest.row.current.sessions)} visits`,
      })
    }
  }

  const revenueRows = data.rows.filter((row) => row.current.revenueMinor !== null)
  if (data.totals.revenueMinor !== null && data.totals.revenueMinor > 0 && revenueRows.length > 0) {
    const top = [...revenueRows].sort(
      (a, b) => (b.current.revenueMinor ?? 0) - (a.current.revenueMinor ?? 0),
    )[0]
    signals.push({
      label: "Revenue leader",
      value: nameOf(top),
      detail: `${money(top.current)}${
        top.shares.revenue !== null ? ` · ${percent(top.shares.revenue)} of selected` : ""
      }`,
    })
  }

  return signals.slice(0, 4)
}

function Skeleton() {
  return (
    <div className="space-y-3" aria-busy aria-label="Loading comparison">
      {[0, 1, 2].map((item) => (
        <div key={item} className="h-14 animate-pulse rounded-xl border border-border/60 bg-muted/40" />
      ))}
    </div>
  )
}

function NeedTwo({ count }: { count: number }) {
  return (
    <div className="rounded-xl border border-dashed border-border bg-background/40 p-5">
      <div className="flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
          <Layers className="size-4" aria-hidden />
        </span>
        <div>
          <p className="text-sm font-medium">Two applications are needed to compare</p>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-muted-foreground">
            This account has {count} application{count === 1 ? "" : "s"} in the analytics portfolio. Build another
            business or connect one that already runs, then its visits appear here.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Link href="/new" className={buttonVariants({ size: "sm" })}>
              Build an application
            </Link>
            <Link href="/new/existing" className={buttonVariants({ variant: "outline", size: "sm" })}>
              Connect a business
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}

function ErrorPanel({ message, onRefresh }: { message: string; onRefresh: () => void }) {
  return (
    <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-4">
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
        <div className="min-w-0">
          <p className="text-sm font-medium">Could not compare these businesses</p>
          <p className="mt-1 break-words text-sm text-muted-foreground">{message}</p>
          <button
            type="button"
            onClick={onRefresh}
            className="mt-3 inline-flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1 text-xs font-medium transition-colors hover:bg-muted"
          >
            <RefreshCw className="size-3.5" aria-hidden />
            Try again
          </button>
        </div>
      </div>
    </div>
  )
}

function ShareOfVisits({
  data,
  colorFor,
  applicationById,
}: {
  data: MultiBusinessComparison
  colorFor: (projectId: string) => string
  applicationById: Map<string, PortfolioApplication>
}) {
  const rows = data.rows.filter((row) => row.current.sessions > 0)
  return (
    <div className="rounded-2xl border border-border/80 bg-muted/15 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-medium">Share of selected visits</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            How the {formatNumber(data.totals.sessions)} visits split across the businesses you chose.
          </p>
        </div>
        <Chip>{rows.length} reporting</Chip>
      </div>

      {rows.length === 0 ? (
        <p className="mt-3 rounded-lg border border-dashed border-border bg-background/40 p-3 text-sm text-muted-foreground">
          No visits were recorded by these businesses in this window.
        </p>
      ) : (
        <>
          <div className="mt-3 flex h-3 overflow-hidden rounded-full bg-muted" aria-hidden>
            {rows.map((row) => (
              <span
                key={row.projectId}
                className="h-full first:rounded-l-full last:rounded-r-full"
                style={{
                  width: `${row.shares.sessions * 100}%`,
                  backgroundColor: colorFor(row.projectId),
                }}
              />
            ))}
          </div>
          <div className="mt-3 grid gap-x-4 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
            {rows.map((row) => (
              <div key={row.projectId} className="flex min-w-0 items-center gap-2 text-xs">
                <span
                  className="size-2 shrink-0 rounded-full"
                  style={{ backgroundColor: colorFor(row.projectId) }}
                  aria-hidden
                />
                <span className="min-w-0 flex-1 truncate">
                  {applicationById.get(row.projectId)?.name ?? row.projectId}
                </span>
                <span className="shrink-0 tabular-nums text-muted-foreground">
                  {formatNumber(row.current.sessions)} · {percent(row.shares.sessions)}
                </span>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  )
}

function ComparisonTable({
  data,
  colorFor,
  applicationById,
}: {
  data: MultiBusinessComparison
  colorFor: (projectId: string) => string
  applicationById: Map<string, PortfolioApplication>
}) {
  const topSessions = data.rows[0]?.current.sessions ?? 0
  const uniqueTop = data.rows.filter((row) => row.current.sessions === topSessions).length === 1
  return (
    <div className="overflow-x-auto rounded-xl border border-border/80">
      <table className="w-full min-w-[960px] text-left text-xs">
        <caption className="sr-only">
          Side-by-side analytics for the selected businesses, including visits, conversion, revenue and change
          from the previous window.
        </caption>
        <thead className="bg-muted/30 text-muted-foreground">
          <tr>
            <th className="px-3 py-2.5 font-medium">Business</th>
            <th className="px-3 py-2.5 font-medium">Visits</th>
            <th className="px-3 py-2.5 font-medium">vs previous</th>
            <th className="px-3 py-2.5 font-medium">Visitors</th>
            <th className="px-3 py-2.5 font-medium">Conversion</th>
            <th className="px-3 py-2.5 font-medium">Revenue</th>
            <th className="px-3 py-2.5 font-medium">Bounce</th>
            <th className="px-3 py-2.5 font-medium">14-day trend</th>
            <th className="px-3 py-2.5 text-right font-medium">Open</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {data.rows.map((row) => {
            const application = applicationById.get(row.projectId)
            const change = delta(row.comparison.sessions)
            const hasHistory = row.current.totalEvents > 0 || row.previous.totalEvents > 0
            return (
              <tr key={row.projectId} className="align-top">
                <td className="px-3 py-3">
                  <div className="flex min-w-0 items-start gap-2">
                    <span
                      className="mt-1 size-2 shrink-0 rounded-full"
                      style={{ backgroundColor: colorFor(row.projectId) }}
                      aria-hidden
                    />
                    <div className="min-w-0">
                      {application ? (
                        <Link
                          href={application.href}
                          title={application.name}
                          className="inline-flex max-w-48 items-center gap-1 font-medium text-foreground hover:text-primary hover:underline"
                        >
                          <span className="truncate">{application.name}</span>
                          <ArrowUpRight className="size-3 shrink-0" aria-hidden />
                        </Link>
                      ) : (
                        <span className="font-medium">{row.projectId}</span>
                      )}
                      <div className="mt-1 flex flex-wrap items-center gap-1">
                        <Chip>{application ? kindLabel(application.kind) : "Application"}</Chip>
                        {row.current.sampled ? <Chip tone="warning">sampled</Chip> : null}
                        {row.rank === 1 && row.current.sessions > 0 && uniqueTop ? (
                          <Chip tone="success">Most visits</Chip>
                        ) : null}
                      </div>
                    </div>
                  </div>
                </td>
                <td className="px-3 py-3">
                  <div className="flex items-center gap-2">
                    <span className="w-12 shrink-0 text-right font-medium tabular-nums">
                      {formatNumber(row.current.sessions)}
                    </span>
                    <span className="h-1.5 w-20 shrink-0 overflow-hidden rounded-full bg-muted" aria-hidden>
                      <span
                        className="block h-full rounded-full"
                        style={{
                          width: `${Math.max(0, Math.min(100, row.shares.sessions * 100))}%`,
                          backgroundColor: colorFor(row.projectId),
                        }}
                      />
                    </span>
                  </div>
                </td>
                <td className="px-3 py-3">
                  {change ? (
                    <span className={cn("text-[11px] font-medium", change.className)}>{change.text}</span>
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                </td>
                <td className="px-3 py-3 tabular-nums">{formatNumber(row.current.visitors)}</td>
                <td className="px-3 py-3 tabular-nums">
                  {row.current.sessions > 0 ? percent(row.current.conversionRate) : "—"}
                </td>
                <td className="px-3 py-3">{money(row.current)}</td>
                <td className="px-3 py-3 tabular-nums">
                  {row.current.sessions > 0 ? percent(row.current.bounceRate) : "—"}
                </td>
                <td className="px-3 py-3">
                  {row.current.sessions > 0 ? (
                    <KpiBarSparkline
                      values={row.current.dailySessions.slice(-14)}
                      color={colorFor(row.projectId)}
                    />
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                </td>
                <td className="px-3 py-3 text-right">
                  {application ? (
                    <Link
                      href={hasHistory ? application.href : application.keysHref}
                      className={cn(
                        "inline-flex items-center gap-1 hover:underline",
                        hasHistory ? "text-primary" : "text-muted-foreground hover:text-primary",
                      )}
                    >
                      {hasHistory ? "Open" : "Set up"}
                      <ArrowUpRight className="size-3" aria-hidden />
                    </Link>
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function ComparisonBody({
  data,
  colorFor,
  applicationById,
  loading,
  exportHref,
  onRefresh,
}: {
  data: MultiBusinessComparison
  colorFor: (projectId: string) => string
  applicationById: Map<string, PortfolioApplication>
  loading: boolean
  exportHref: string | null
  onRefresh: () => void
}) {
  const signals = signalsFor(data, applicationById)
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-xs text-muted-foreground">
            Compared with the previous {data.previousWindowDays} days.
          </p>
          {data.sampled ? <Chip tone="warning">Sampled read</Chip> : null}
          {loading ? <span className="text-xs text-muted-foreground">Updating…</span> : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1 text-xs font-medium transition-colors hover:bg-muted disabled:opacity-50"
          >
            <RefreshCw className={cn("size-3.5", loading && "animate-spin")} aria-hidden />
            Refresh
          </button>
          {exportHref ? (
            <Link
              href={exportHref}
              className="inline-flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1 text-xs font-medium transition-colors hover:bg-muted"
            >
              <Download className="size-3.5" aria-hidden />
              Export comparison
            </Link>
          ) : null}
        </div>
      </div>

      {data.sampled ? (
        <p className="rounded-lg border border-amber-500/25 bg-amber-500/5 p-2.5 text-xs leading-5 text-amber-700 dark:text-amber-300">
          This read hit the portfolio event cap. Every number is a floor; a business with no row may still have older
          visits outside the sample.
        </p>
      ) : null}

      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile
          label="Selected visits"
          value={formatNumber(data.totals.sessions)}
          hint={`Across ${data.rows.length} businesses`}
        />
        <StatTile
          label="Visitors"
          value={formatNumber(data.totals.visitors)}
          hint={`${formatNumber(data.totals.conversions)} converted`}
        />
        <StatTile
          label="Conversion"
          value={data.totals.sessions > 0 ? percent(data.totals.conversionRate) : "—"}
          hint={data.totals.sessions > 0 ? "Converters ÷ visitors" : "No visits in this window"}
        />
        <StatTile
          label="Revenue"
          value={money(data.totals)}
          hint={
            data.totals.revenueMinor === null
              ? data.totals.revenueCurrencies > 1
                ? "Mixed currencies are not totalled"
                : "No revenue recorded"
              : "Selected businesses"
          }
        />
      </div>

      <ShareOfVisits data={data} colorFor={colorFor} applicationById={applicationById} />

      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-sm font-medium">What stands out</p>
            <p className="text-xs text-muted-foreground">
              Leaders are named only when the sample supports the comparison.
            </p>
          </div>
          <Chip>{data.projectsWithData} reporting</Chip>
        </div>
        {signals.length === 0 ? (
          <p className="mt-2 rounded-xl border border-dashed border-border bg-background/40 p-3 text-sm text-muted-foreground">
            Not enough recorded activity to name a leader yet. The table still shows every selected business.
          </p>
        ) : (
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {signals.map((signal) => (
              <div key={signal.label} className="rounded-xl border border-border/80 bg-muted/15 p-3">
                <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
                  {signal.label}
                </p>
                <p className="mt-1 truncate text-sm font-medium">{signal.value}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">{signal.detail}</p>
              </div>
            ))}
          </div>
        )}
      </div>

      <ComparisonTable data={data} colorFor={colorFor} applicationById={applicationById} />

      {data.totals.revenueCurrencies > 1 ? (
        <p className="text-xs text-muted-foreground">
          Revenue is shown per business. A cross-business revenue total and change are not reported when the selected
          businesses use different currencies.
        </p>
      ) : null}
    </div>
  )
}

export function MultiBusinessComparisonLocked({ message }: { message?: string }) {
  return (
    <SectionCard
      icon={Scale}
      title="Compare businesses"
      description="Put several businesses side by side: visits, conversion, revenue and momentum, with the totals for just the set you choose."
      actions={<Chip tone="primary">Scale</Chip>}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="max-w-2xl text-sm leading-6 text-muted-foreground">
          {message ?? "Multi-business analytics is included on Scale. Upgrade to compare several businesses at once."}
        </p>
        <div className="flex shrink-0 flex-wrap gap-2">
          <Link href="/pricing" className={buttonVariants({ size: "sm" })}>
            See Scale
          </Link>
          <Link href="/settings/billing" className={buttonVariants({ variant: "outline", size: "sm" })}>
            Billing
          </Link>
        </div>
      </div>
    </SectionCard>
  )
}

export function MultiBusinessComparisonView({
  applications,
  selectedIds,
  data,
  windowDays,
  loading,
  error,
  notice,
  exportHref,
  onToggle,
  onRefresh,
}: {
  applications: PortfolioApplication[]
  selectedIds: string[]
  data: MultiBusinessComparison | null
  windowDays: number
  loading: boolean
  error: string | null
  notice: string | null
  exportHref: string | null
  onToggle: (projectId: string) => void
  onRefresh: () => void
}) {
  if (applications.length < MIN_COMPARISON_BUSINESSES) {
    return (
      <SectionCard
        icon={Layers}
        title="Compare businesses"
        description="See several businesses side by side once this account has more than one application recording analytics."
        actions={<Chip>{applications.length} application{applications.length === 1 ? "" : "s"}</Chip>}
      >
        <NeedTwo count={applications.length} />
      </SectionCard>
    )
  }

  const selectedSet = new Set(selectedIds)
  const applicationById = new Map(applications.map((application) => [application.projectId, application]))
  const colorFor = (projectId: string) => {
    const index = selectedIds.indexOf(projectId)
    return ANALYTICS_CHART_COLORS[(index >= 0 ? index : 0) % ANALYTICS_CHART_COLORS.length]
  }

  return (
    <SectionCard
      icon={BarChart3}
      title="Compare businesses"
      description="Choose two to six applications to compare visits, conversion, revenue and momentum side by side. Totals cover only the businesses you select."
      actions={
        <>
          <Chip>{selectedIds.length} selected</Chip>
          <Chip>Last {windowDays} days</Chip>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
              Choose businesses
            </p>
            <p className="text-xs text-muted-foreground">
              {MIN_COMPARISON_BUSINESSES}–{MAX_COMPARISON_BUSINESSES} at a time
            </p>
          </div>
          <div
            className="mt-2 flex max-h-28 flex-wrap gap-2 overflow-y-auto pr-1"
            role="group"
            aria-label="Businesses to compare"
          >
            {applications.map((application) => {
              const selected = selectedSet.has(application.projectId)
              return (
                <button
                  key={application.projectId}
                  type="button"
                  aria-pressed={selected}
                  title={application.name}
                  onClick={() => onToggle(application.projectId)}
                  className={cn(
                    "inline-flex max-w-full items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors",
                    selected
                      ? "border-primary/40 bg-primary/10 text-primary"
                      : "border-border bg-background text-muted-foreground hover:border-primary/30 hover:text-foreground",
                  )}
                >
                  <span
                    className="size-2 shrink-0 rounded-full"
                    style={{ backgroundColor: selected ? colorFor(application.projectId) : "var(--muted-foreground)" }}
                    aria-hidden
                  />
                  <span className="max-w-40 truncate">{application.name}</span>
                  {selected ? (
                    <Check className="size-3 shrink-0" aria-hidden />
                  ) : (
                    <Plus className="size-3 shrink-0" aria-hidden />
                  )}
                </button>
              )
            })}
          </div>
          {notice ? (
            <p role="status" className="mt-2 text-xs text-amber-600 dark:text-amber-400">
              {notice}
            </p>
          ) : null}
        </div>

        {selectedIds.length < MIN_COMPARISON_BUSINESSES ? (
          <div className="rounded-xl border border-dashed border-border bg-background/40 p-4 text-sm text-muted-foreground">
            Choose at least {MIN_COMPARISON_BUSINESSES} businesses above to see the comparison.
          </div>
        ) : loading && !data ? (
          <Skeleton />
        ) : error && !data ? (
          <ErrorPanel message={error} onRefresh={onRefresh} />
        ) : data ? (
          <ComparisonBody
            data={data}
            colorFor={colorFor}
            applicationById={applicationById}
            loading={loading}
            exportHref={exportHref}
            onRefresh={onRefresh}
          />
        ) : (
          <ErrorPanel message="No comparison was returned." onRefresh={onRefresh} />
        )}
      </div>
    </SectionCard>
  )
}
