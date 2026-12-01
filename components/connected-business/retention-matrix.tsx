"use client"

import { useEffect, useState, type CSSProperties, type FocusEvent, type MouseEvent } from "react"
import { Repeat2, UserRound } from "lucide-react"
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"

import type { ProductRetention } from "@/lib/analytics/product/insights"
import { cn } from "@/lib/utils"

import { Chip, SectionCard } from "./page-ui"
import {
  averageCohortSize,
  formatCohortDay,
  isFuturePeriod,
  parseCohort,
  periodLabel,
  periodStart,
  retentionAverages,
  retentionCurve,
  retentionPercent,
  retentionRate,
  retentionTileStyle,
  type RetentionAverage,
  type RetentionCurvePoint,
} from "./retention-view"

type RetentionView = "heatmap" | "curve"

interface TooltipContent {
  title: string
  period: string
  detail: string
}

interface TooltipState extends TooltipContent {
  x: number
  y: number
}

/**
 * Cohort retention as a heatmap matrix, with a curve view for the average.
 * The read model is unchanged: every number here comes from `retention`, and
 * only the presentation of a cohort, a period and an average lives below.
 */
export function RetentionMatrix({ retention }: { retention: ProductRetention }) {
  const [view, setView] = useState<RetentionView>("heatmap")
  const [now] = useState(() => Date.now())
  const [tooltip, setTooltip] = useState<TooltipState | null>(null)

  const averages = retentionAverages(retention, now)
  const curve = retentionCurve(retention, now)
  const empty = retention.cohorts.length === 0

  function showTooltip(
    event: MouseEvent<HTMLElement> | FocusEvent<HTMLElement>,
    content: TooltipContent,
  ) {
    const rect = event.currentTarget.getBoundingClientRect()
    const half = 116
    setTooltip({
      ...content,
      x: Math.min(Math.max(rect.left + rect.width / 2, half), Math.max(half, window.innerWidth - half)),
      y: rect.top,
    })
  }

  function hideTooltip() {
    setTooltip(null)
  }

  return (
    <SectionCard
      icon={Repeat2}
      title="Do they come back?"
      description={
        retention.unit === "week"
          ? "Weekly user retention after first visit."
          : "Daily user retention after first visit."
      }
      actions={
        <div className="flex flex-wrap items-center justify-end gap-2">
          {empty ? null : (
            <Chip>
              {retention.cohorts.length} cohort{retention.cohorts.length === 1 ? "" : "s"}
            </Chip>
          )}
          {empty ? null : <ViewSwitcher view={view} onChange={setView} />}
        </div>
      }
    >
      {empty ? (
        <p className="rounded-xl border border-dashed border-border bg-background/40 p-4 text-sm leading-6 text-muted-foreground">
          <span className="font-medium text-foreground">No cohorts yet.</span> Retention needs at least one visit in
          the window. The first cohort appears after the first full period.
        </p>
      ) : view === "heatmap" ? (
        <RetentionHeatmap
          retention={retention}
          averages={averages}
          now={now}
          onShowTooltip={showTooltip}
          onHideTooltip={hideTooltip}
        />
      ) : (
        <RetentionCurveView points={curve} unit={retention.unit} />
      )}

      {tooltip ? (
        <div
          role="tooltip"
          className="pointer-events-none fixed z-50 w-56 rounded-xl border border-border bg-card/95 p-3 text-xs shadow-xl backdrop-blur"
          style={{ left: tooltip.x, top: tooltip.y, transform: "translate(-50%, calc(-100% - 10px))" }}
        >
          <p className="font-medium text-foreground">{tooltip.title}</p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">{tooltip.period}</p>
          <p className="mt-1.5 text-[11px] leading-5 text-foreground/90">{tooltip.detail}</p>
        </div>
      ) : null}
    </SectionCard>
  )
}

function ViewSwitcher({ view, onChange }: { view: RetentionView; onChange: (view: RetentionView) => void }) {
  const options: Array<{ id: RetentionView; label: string }> = [
    { id: "heatmap", label: "Heatmap" },
    { id: "curve", label: "Curve" },
  ]
  return (
    <div
      role="group"
      aria-label="Retention view"
      className="inline-flex rounded-full border border-border/80 bg-muted/50 p-0.5"
    >
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          aria-pressed={view === option.id}
          onClick={() => onChange(option.id)}
          className={cn(
            "rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            view === option.id
              ? "bg-background text-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}

function RetentionHeatmap({
  retention,
  averages,
  now,
  onShowTooltip,
  onHideTooltip,
}: {
  retention: ProductRetention
  averages: Array<RetentionAverage | null>
  now: number
  onShowTooltip: (event: MouseEvent<HTMLElement> | FocusEvent<HTMLElement>, content: TooltipContent) => void
  onHideTooltip: () => void
}) {
  const periods = Array.from({ length: retention.periods }, (_, index) => index)

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] border-separate border-spacing-1.5 text-left">
        <thead>
          <tr>
            <th scope="col" className="px-2 py-1 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
              Cohort
            </th>
            <th scope="col" className="px-2 py-1 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
              Visitors
            </th>
            {periods.map((index) => (
              <th
                key={`head-${index}`}
                scope="col"
                className="px-1 py-1 text-center font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground"
              >
                P{index}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row" className="px-2 py-1 text-[11px] font-medium text-foreground">
              Average
            </th>
            <td className="px-1 py-1">
              <VisitorsPill users={averageCohortSize(retention)} />
            </td>
            {periods.map((index) => {
              const average = averages[index]
              return (
                <td key={`avg-${index}`} className="p-0 align-middle">
                  {average ? (
                    <RetentionTile
                      tone="active"
                      rate={average.rate}
                      detail={`${average.cohorts} cohort${average.cohorts === 1 ? "" : "s"}`}
                      tooltip={{
                        title: "Average",
                        period: periodLabel(retention.unit, index),
                        detail: `${retentionPercent(average.rate)}% across ${average.cohorts} cohort${
                          average.cohorts === 1 ? "" : "s"
                        } that reached this period`,
                      }}
                      onShowTooltip={onShowTooltip}
                      onHideTooltip={onHideTooltip}
                    />
                  ) : (
                    <RetentionTile
                      tone="future"
                      tooltip={{
                        title: "Average",
                        period: periodLabel(retention.unit, index),
                        detail: "No cohort has reached this period yet",
                      }}
                      onShowTooltip={onShowTooltip}
                      onHideTooltip={onHideTooltip}
                    />
                  )}
                </td>
              )
            })}
          </tr>

          <tr aria-hidden="true">
            <td colSpan={retention.periods + 2} className="p-0">
              <div className="mx-1 h-px bg-border/80" />
            </td>
          </tr>

          {retention.cohorts.map((cohort) => {
            const meta = parseCohort(cohort.cohort)
            return (
              <tr key={cohort.cohort}>
                <th scope="row" className="whitespace-nowrap px-2 py-1 text-[11px] font-medium text-foreground">
                  {meta.label}
                </th>
                <td className="px-1 py-1">
                  <VisitorsPill users={cohort.users} />
                </td>
                {periods.map((index) => {
                  const future = isFuturePeriod(meta, index, retention.unit, now)
                  const retained = cohort.retained[index] ?? 0
                  const rate = retentionRate(retained, cohort.users)

                  if (future) {
                    const start = periodStart(meta, index, retention.unit)
                    return (
                      <td key={`${cohort.cohort}-${index}`} className="p-0 align-middle">
                        <RetentionTile
                          tone="future"
                          tooltip={{
                            title: meta.label,
                            period: periodLabel(retention.unit, index),
                            detail:
                              start !== null
                                ? `Hasn't started yet — it opens ${formatCohortDay(start)}`
                                : "This period has not started yet",
                          }}
                          onShowTooltip={onShowTooltip}
                          onHideTooltip={onHideTooltip}
                        />
                      </td>
                    )
                  }

                  return (
                    <td key={`${cohort.cohort}-${index}`} className="p-0 align-middle">
                      <RetentionTile
                        tone={rate > 0 ? "active" : "zero"}
                        rate={rate}
                        detail={cohort.users > 0 ? String(retained) : "0"}
                        tooltip={{
                          title: meta.label,
                          period: periodLabel(retention.unit, index),
                          detail:
                            cohort.users > 0
                              ? `${retained} of ${cohort.users} returning visitors (${retentionPercent(rate)}%)`
                              : "No visitors in this cohort",
                        }}
                        onShowTooltip={onShowTooltip}
                        onHideTooltip={onHideTooltip}
                      />
                    </td>
                  )
                })}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function VisitorsPill({ users }: { users: number }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[11px] tabular-nums text-muted-foreground">
      <UserRound className="size-3" aria-hidden />
      {users.toLocaleString("en-US")}
    </span>
  )
}

function RetentionTile({
  tone,
  rate = 0,
  detail,
  tooltip,
  onShowTooltip,
  onHideTooltip,
}: {
  tone: "active" | "zero" | "future"
  rate?: number
  detail?: string
  tooltip: TooltipContent
  onShowTooltip: (event: MouseEvent<HTMLElement> | FocusEvent<HTMLElement>, content: TooltipContent) => void
  onHideTooltip: () => void
}) {
  const base =
    "flex h-11 w-full min-w-[58px] flex-col items-center justify-center rounded-lg px-1 text-center transition-transform duration-150 hover:z-10 hover:scale-[1.03] focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
  const shared = {
    onMouseEnter: (event: MouseEvent<HTMLElement>) => onShowTooltip(event, tooltip),
    onMouseLeave: onHideTooltip,
    onFocus: (event: FocusEvent<HTMLElement>) => onShowTooltip(event, tooltip),
    onBlur: onHideTooltip,
  }

  if (tone === "future") {
    return (
      <div
        {...shared}
        tabIndex={0}
        aria-label={`${tooltip.title}, ${tooltip.period}: ${tooltip.detail}`}
        className={cn(base, "border border-dashed border-border/70 text-muted-foreground/60 hover:scale-[1.01]")}
      >
        <span className="text-sm leading-none">—</span>
      </div>
    )
  }

  const percent = retentionPercent(rate)

  if (tone === "zero") {
    return (
      <div
        {...shared}
        tabIndex={0}
        aria-label={`${tooltip.title}, ${tooltip.period}: ${tooltip.detail}`}
        className={cn(base, "bg-slate-100 text-slate-500 dark:bg-slate-800/50 dark:text-slate-400")}
      >
        <span className="text-[13px] font-semibold leading-none tabular-nums">0%</span>
        <span className="mt-1 text-[10px] leading-none opacity-80">({detail ?? "0"})</span>
      </div>
    )
  }

  return (
    <div
      {...shared}
      tabIndex={0}
      aria-label={`${tooltip.title}, ${tooltip.period}: ${tooltip.detail}`}
      style={retentionTileStyle(rate) as CSSProperties}
      className={cn(
        base,
        "bg-[var(--retention-tile)] dark:bg-[var(--retention-tile-dark)]",
        percent >= 50 ? "text-white" : "text-slate-900 dark:text-slate-100",
      )}
    >
      <span className="text-[13px] font-semibold leading-none tabular-nums">{percent}%</span>
      <span className="mt-1 text-[10px] leading-none opacity-80">({detail ?? "0"})</span>
    </div>
  )
}

function useMounted() {
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])
  return mounted
}

function RetentionCurveView({ points, unit }: { points: RetentionCurvePoint[]; unit: ProductRetention["unit"] }) {
  const mounted = useMounted()
  const measured = points.filter((point) => point.value !== null).length

  if (!mounted) return <div className="h-60 w-full" aria-hidden />

  return (
    <div>
      <div className="h-60 w-full" dir="ltr">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={points} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
            <defs>
              <linearGradient id="retention-curve-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--color-emerald-500)" stopOpacity={0.32} />
                <stop offset="100%" stopColor="var(--color-emerald-500)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
            <XAxis
              dataKey="label"
              tickLine={false}
              axisLine={false}
              tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
            />
            <YAxis
              domain={[0, 100]}
              ticks={[0, 25, 50, 75, 100]}
              tickFormatter={(value: number) => `${value}%`}
              tickLine={false}
              axisLine={false}
              width={38}
              tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
            />
            <Tooltip cursor={{ stroke: "var(--border)" }} content={<RetentionCurveTooltip />} />
            <Area
              type="monotone"
              dataKey="value"
              name="Average retention"
              stroke="var(--color-emerald-500)"
              strokeWidth={2}
              fill="url(#retention-curve-fill)"
              dot={{ r: 3, strokeWidth: 0, fill: "var(--color-emerald-500)" }}
              activeDot={{ r: 5 }}
              connectNulls={false}
              isAnimationActive={false}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <p className="mt-2 text-[10px] text-muted-foreground">
        Average across the {measured} measured period{measured === 1 ? "" : "s"} · P0 is the first {unit}. Periods no
        cohort has reached are left blank.
      </p>
    </div>
  )
}

function RetentionCurveTooltip({
  active,
  payload,
}: {
  active?: boolean
  payload?: Array<{ payload?: RetentionCurvePoint }>
}) {
  const point = payload?.[0]?.payload
  if (!active || !point || point.value === null) return null
  return (
    <div className="rounded-xl border border-border bg-card/95 px-3 py-2 text-xs shadow-lg backdrop-blur">
      <p className="font-medium text-foreground">
        {point.label} · {point.value.toFixed(1)}%
      </p>
      <p className="mt-0.5 text-muted-foreground">
        Average across {point.cohorts} cohort{point.cohorts === 1 ? "" : "s"}
      </p>
    </div>
  )
}
