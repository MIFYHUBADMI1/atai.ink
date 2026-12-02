"use client"

import { useEffect, useMemo, useState } from "react"
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react"
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  LabelList,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"

import type { ProductDayStat } from "@/lib/analytics/product/summary"

/**
 * Interactive chart primitives for the connected-business analytics dashboard.
 *
 * They follow the same rules as the Ads & Growth Center charts: a `useMounted`
 * guard so server render and first client paint agree, fixed-height placeholders
 * before mount, `isAnimationActive={false}`, `dir="ltr"` containers and themed
 * tooltips built from CSS variables. Every chart renders only recorded data;
 * callers pass an empty array when nothing was measured and show an honest
 * empty state instead.
 */

export const ANALYTICS_CHART_COLORS = [
  "var(--primary)",
  "var(--color-emerald-500)",
  "var(--color-amber-500)",
  "var(--color-sky-500)",
  "var(--color-violet-500)",
  "var(--color-rose-500)",
]

function useMounted() {
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])
  return mounted
}

function shortDay(date: string): string {
  const [, month, day] = date.split("-")
  return month && day ? `${month}/${day}` : date
}

interface TooltipEntry {
  name?: string | number
  value?: string | number
  dataKey?: string | number
  color?: string
  payload?: Record<string, unknown>
}

function AnalyticsTooltip({
  active,
  payload,
  label,
  suffix,
}: {
  active?: boolean
  payload?: TooltipEntry[]
  label?: string | number
  suffix?: string
}) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-xl border border-border bg-card/95 px-3 py-2 text-xs shadow-lg backdrop-blur">
      {label !== undefined ? <p className="font-medium text-foreground">{label}</p> : null}
      <div className="mt-1 flex flex-col gap-0.5">
        {payload.map((entry, index) => (
          <p key={`${entry.dataKey ?? entry.name ?? index}`} className="flex items-center gap-2 text-muted-foreground">
            <span
              className="size-2 rounded-full"
              style={{ backgroundColor: entry.color ?? (entry.payload?.fill as string | undefined) }}
              aria-hidden
            />
            <span className="min-w-0 flex-1">{entry.name}</span>
            <span className="font-medium tabular-nums text-foreground">
              {typeof entry.value === "number" ? entry.value.toLocaleString("en-US") : entry.value}
              {suffix ? ` ${suffix}` : ""}
            </span>
          </p>
        ))}
      </div>
    </div>
  )
}

/** Compact sparkline for a KPI card. Renders a placeholder when < 2 points. */
export function KpiSparkline({ values, color = "var(--primary)" }: { values: number[]; color?: string }) {
  const mounted = useMounted()
  const data = useMemo(() => {
    const series = values.length === 1 ? [values[0], values[0]] : values
    return series.map((value, index) => ({ index, value }))
  }, [values])

  if (!mounted || data.length < 2) return <div className="h-10 w-full" aria-hidden />

  return (
    <div className="h-10 w-full" dir="ltr" aria-hidden>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 2, right: 0, bottom: 0, left: 0 }}>
          <defs>
            <linearGradient id={`spark-${color.replace(/[^a-z0-9]/gi, "")}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.28} />
              <stop offset="100%" stopColor={color} stopOpacity={0} />
            </linearGradient>
          </defs>
          <Area
            type="monotone"
            dataKey="value"
            stroke={color}
            strokeWidth={2}
            fill={`url(#spark-${color.replace(/[^a-z0-9]/gi, "")})`}
            dot={false}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}

/**
 * The day-over-day change, computed from the series the server already sent.
 * Two days are the minimum, and a zero previous value has no percentage to
 * report — both cases return null and the badge stays hidden.
 */
export function dayOverDayChange(values: number[]): number | null {
  if (values.length < 2) return null
  const previous = values[values.length - 2]
  const current = values[values.length - 1]
  if (!Number.isFinite(previous) || !Number.isFinite(current) || previous === 0) return null
  return ((current - previous) / previous) * 100
}

function DeltaBadge({ change }: { change: number | null }) {
  if (change === null) return null
  const rounded = Math.round(change)
  if (rounded === 0) {
    return (
      <span className="inline-flex items-center gap-0.5 rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-muted-foreground">
        <Minus className="size-2.5" aria-hidden />
        0%
      </span>
    )
  }
  const up = rounded > 0
  return (
    <span
      className={
        up
          ? "inline-flex items-center gap-0.5 rounded-full bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-emerald-700 dark:text-emerald-400"
          : "inline-flex items-center gap-0.5 rounded-full bg-rose-500/10 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-rose-700 dark:text-rose-400"
      }
    >
      {up ? <ArrowUpRight className="size-2.5" aria-hidden /> : <ArrowDownRight className="size-2.5" aria-hidden />}
      {Math.abs(rounded)}%
    </span>
  )
}

function TrafficKpi({ label, value, change }: { label: string; value: number; change: number | null }) {
  return (
    <div className="min-w-0 rounded-xl border border-border/70 bg-background/40 p-3">
      <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">{label}</p>
      <div className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <span className="text-2xl font-semibold tabular-nums tracking-tight">{value.toLocaleString("en-US")}</span>
        <DeltaBadge change={change} />
      </div>
      <p className="mt-0.5 text-[10px] text-muted-foreground">latest day</p>
    </div>
  )
}

interface ValueLabelProps {
  x?: number | string
  y?: number | string
  value?: number | string
  index?: number
}

function ValueLabel({
  x,
  y,
  value,
  index,
  lastIndex,
  everyBar,
  fill,
}: ValueLabelProps & { lastIndex: number; everyBar: boolean; fill: string }) {
  if (!everyBar && index !== lastIndex) return null
  const numeric = typeof value === "number" ? value : Number(value)
  if (!Number.isFinite(numeric)) return null
  return (
    <text x={Number(x)} y={Number(y) - 4} textAnchor="middle" fontSize={9} fill={fill} opacity={0.9}>
      {numeric}
    </text>
  )
}

function valueLabel(fill: string, everyBar: boolean, lastIndex: number) {
  return (props: ValueLabelProps) => (
    <ValueLabel {...props} lastIndex={lastIndex} everyBar={everyBar} fill={fill} />
  )
}

/**
 * Trend over time. Above the chart, one card per series carries the latest
 * day and its day-over-day change. Few days render as grouped bars with the
 * number above each bar (up to ten days; a denser window labels the last
 * one), and a longer window keeps the area/lines. From five days on, page
 * views sit on the left axis and the two people counts on the right, so they
 * are not squashed under the view total.
 */
export function TrafficTrendChart({ daily, height = 280 }: { daily: ProductDayStat[]; height?: number }) {
  const mounted = useMounted()
  const data = useMemo(
    () =>
      daily.map((day) => ({
        label: shortDay(day.date),
        pageViews: day.pageViews,
        sessions: day.sessions,
        visitors: day.visitors,
      })),
    [daily],
  )

  const latest = data[data.length - 1]
  const viewsChange = dayOverDayChange(data.map((day) => day.pageViews))
  const sessionsChange = dayOverDayChange(data.map((day) => day.sessions))
  const visitorsChange = dayOverDayChange(data.map((day) => day.visitors))

  if (data.length === 0) {
    return <div style={{ height }} className="w-full rounded-xl border border-dashed border-border/70 bg-muted/20" aria-hidden />
  }

  const useBars = data.length <= 14
  const dualAxis = data.length >= 5
  const everyBar = data.length <= 10
  const lastIndex = data.length - 1

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-2 sm:grid-cols-3">
        <TrafficKpi label="Page views" value={latest.pageViews} change={viewsChange} />
        <TrafficKpi label="Visits" value={latest.sessions} change={sessionsChange} />
        <TrafficKpi label="Visitors" value={latest.visitors} change={visitorsChange} />
      </div>

      <div style={{ height }} dir="ltr" className="w-full">
        {!mounted ? (
          <div className="size-full rounded-xl border border-dashed border-border/70 bg-muted/20" aria-hidden />
        ) : useBars ? (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 18, right: dualAxis ? 2 : 8, bottom: 0, left: -12 }} barGap={2} barCategoryGap="22%">
              <CartesianGrid stroke="currentColor" strokeOpacity={0.08} vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 10, fill: "var(--muted-foreground)" }}
                tickLine={false}
                axisLine={{ stroke: "var(--border)" }}
                minTickGap={12}
              />
              <YAxis
                yAxisId="views"
                tick={{ fontSize: 10, fill: "var(--muted-foreground)" }}
                tickLine={false}
                axisLine={false}
                width={36}
                allowDecimals={false}
              />
              {dualAxis ? (
                <YAxis
                  yAxisId="people"
                  orientation="right"
                  tick={{ fontSize: 10, fill: "var(--muted-foreground)" }}
                  tickLine={false}
                  axisLine={false}
                  width={30}
                  allowDecimals={false}
                />
              ) : null}
              <Tooltip content={<AnalyticsTooltip />} cursor={{ fill: "var(--accent)", fillOpacity: 0.25 }} />
              <Bar
                yAxisId="views"
                dataKey="pageViews"
                name="Page views"
                fill="var(--primary)"
                fillOpacity={0.9}
                radius={[4, 4, 0, 0]}
                maxBarSize={16}
                isAnimationActive={false}
              >
                <LabelList dataKey="pageViews" content={valueLabel("var(--primary)", everyBar, lastIndex) as never} />
              </Bar>
              <Bar
                yAxisId={dualAxis ? "people" : "views"}
                dataKey="sessions"
                name="Visits"
                fill="var(--color-emerald-500)"
                fillOpacity={0.9}
                radius={[4, 4, 0, 0]}
                maxBarSize={16}
                isAnimationActive={false}
              >
                <LabelList
                  dataKey="sessions"
                  content={valueLabel("var(--color-emerald-600)", everyBar, lastIndex) as never}
                />
              </Bar>
              <Bar
                yAxisId={dualAxis ? "people" : "views"}
                dataKey="visitors"
                name="Visitors"
                fill="var(--color-amber-500)"
                fillOpacity={0.9}
                radius={[4, 4, 0, 0]}
                maxBarSize={16}
                isAnimationActive={false}
              >
                <LabelList
                  dataKey="visitors"
                  content={valueLabel("var(--color-amber-600)", everyBar, lastIndex) as never}
                />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={data} margin={{ top: 18, right: 2, bottom: 0, left: -12 }}>
              <defs>
                <linearGradient id="analytics-views" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--primary)" stopOpacity={0.28} />
                  <stop offset="100%" stopColor="var(--primary)" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="currentColor" strokeOpacity={0.08} vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 10, fill: "var(--muted-foreground)" }}
                tickLine={false}
                axisLine={{ stroke: "var(--border)" }}
                minTickGap={24}
              />
              <YAxis
                yAxisId="views"
                tick={{ fontSize: 10, fill: "var(--muted-foreground)" }}
                tickLine={false}
                axisLine={false}
                width={36}
                allowDecimals={false}
              />
              <YAxis
                yAxisId="people"
                orientation="right"
                tick={{ fontSize: 10, fill: "var(--muted-foreground)" }}
                tickLine={false}
                axisLine={false}
                width={30}
                allowDecimals={false}
              />
              <Tooltip content={<AnalyticsTooltip />} cursor={{ stroke: "var(--border)" }} />
              <Area
                yAxisId="views"
                type="monotone"
                dataKey="pageViews"
                name="Page views"
                stroke="var(--primary)"
                strokeWidth={2}
                fill="url(#analytics-views)"
                dot={false}
                activeDot={{ r: 3 }}
                isAnimationActive={false}
              >
                <LabelList dataKey="pageViews" content={valueLabel("var(--primary)", false, lastIndex) as never} />
              </Area>
              <Line
                yAxisId="people"
                type="monotone"
                dataKey="sessions"
                name="Visits"
                stroke="var(--color-emerald-500)"
                strokeWidth={2}
                dot={false}
                activeDot={{ r: 3 }}
                isAnimationActive={false}
              >
                <LabelList
                  dataKey="sessions"
                  content={valueLabel("var(--color-emerald-600)", false, lastIndex) as never}
                />
              </Line>
              <Line
                yAxisId="people"
                type="monotone"
                dataKey="visitors"
                name="Visitors"
                stroke="var(--color-amber-500)"
                strokeWidth={2}
                dot={false}
                activeDot={{ r: 3 }}
                isAnimationActive={false}
              >
                <LabelList
                  dataKey="visitors"
                  content={valueLabel("var(--color-amber-600)", false, lastIndex) as never}
                />
              </Line>
            </ComposedChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  )
}

export interface BarDatum {
  label: string
  value: number
}

/** Horizontal bars for comparing categories (pages, channels, devices, steps). */
export function HorizontalBarChart({
  data,
  color = "var(--primary)",
  height,
  unit = "",
}: {
  data: BarDatum[]
  color?: string
  height?: number
  unit?: string
}) {
  const mounted = useMounted()
  const resolvedHeight = height ?? Math.max(data.length * 36, 120)

  if (!mounted || data.length === 0) {
    return (
      <div style={{ height: resolvedHeight }} className="w-full rounded-xl border border-dashed border-border/70 bg-muted/20" aria-hidden />
    )
  }

  return (
    <div style={{ height: resolvedHeight }} dir="ltr" className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 0, right: 28, bottom: 0, left: 4 }}>
          <XAxis type="number" hide />
          <YAxis
            type="category"
            dataKey="label"
            orientation="left"
            width={132}
            tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
            tickLine={false}
            axisLine={false}
            tickFormatter={(value: string) => (value.length > 20 ? `${value.slice(0, 19)}…` : value)}
          />
          <Tooltip
            cursor={{ fill: "var(--accent)", fillOpacity: 0.35 }}
            content={<AnalyticsTooltip suffix={unit} />}
          />
          <Bar dataKey="value" name="Sessions" fill={color} fillOpacity={0.85} radius={[0, 4, 4, 0]} maxBarSize={18} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

export interface DonutSlice {
  name: string
  value: number
}

/** Donut with a centre total and a readable legend beside it. */
export function DistributionDonut({
  slices,
  centerLabel,
  centerValue,
  size = 176,
}: {
  slices: DonutSlice[]
  centerLabel: string
  centerValue: string
  size?: number
}) {
  const mounted = useMounted()
  const total = slices.reduce((sum, slice) => sum + slice.value, 0)

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="relative shrink-0" style={{ width: size, height: size }} dir="ltr">
        {!mounted || total === 0 ? (
          <div className="size-full rounded-full border border-dashed border-border/70 bg-muted/20" aria-hidden />
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Tooltip content={<AnalyticsTooltip />} />
              <Pie
                data={slices}
                dataKey="value"
                nameKey="name"
                innerRadius="64%"
                outerRadius="96%"
                paddingAngle={2}
                isAnimationActive={false}
              >
                {slices.map((slice, index) => (
                  <Cell key={slice.name} fill={ANALYTICS_CHART_COLORS[index % ANALYTICS_CHART_COLORS.length]} />
                ))}
              </Pie>
            </PieChart>
          </ResponsiveContainer>
        )}
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-2xl font-semibold tabular-nums tracking-tight">{centerValue}</span>
          <span className="text-[11px] text-muted-foreground">{centerLabel}</span>
        </div>
      </div>

      <ul className="flex w-full min-w-0 flex-col gap-1.5">
        {slices.map((slice, index) => {
          const share = total > 0 ? Math.round((slice.value / total) * 100) : 0
          return (
            <li key={slice.name} className="flex min-w-0 items-center gap-2 text-xs">
              <span
                className="size-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: ANALYTICS_CHART_COLORS[index % ANALYTICS_CHART_COLORS.length] }}
                aria-hidden
              />
              <span className="min-w-0 flex-1 truncate">{slice.name}</span>
              <span className="shrink-0 tabular-nums text-muted-foreground">{slice.value}</span>
              <span className="w-9 shrink-0 text-right font-medium tabular-nums">{share}%</span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
