"use client"

import { useEffect, useMemo, useState } from "react"
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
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

/** Trend over time: page views as an area, visits and visitors as lines. */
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

  if (!mounted || data.length === 0) {
    return <div style={{ height }} className="w-full rounded-xl border border-dashed border-border/70 bg-muted/20" aria-hidden />
  }

  return (
    <div style={{ height }} dir="ltr" className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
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
            tick={{ fontSize: 10, fill: "var(--muted-foreground)" }}
            tickLine={false}
            axisLine={false}
            width={40}
            allowDecimals={false}
          />
          <Tooltip content={<AnalyticsTooltip />} cursor={{ stroke: "var(--border)" }} />
          <Area
            type="monotone"
            dataKey="pageViews"
            name="Page views"
            stroke="var(--primary)"
            strokeWidth={2}
            fill="url(#analytics-views)"
            dot={false}
            activeDot={{ r: 3 }}
            isAnimationActive={false}
          />
          <Line
            type="monotone"
            dataKey="sessions"
            name="Visits"
            stroke="var(--color-emerald-500)"
            strokeWidth={2}
            dot={false}
            activeDot={{ r: 3 }}
            isAnimationActive={false}
          />
          <Line
            type="monotone"
            dataKey="visitors"
            name="Visitors"
            stroke="var(--color-amber-500)"
            strokeWidth={2}
            dot={false}
            activeDot={{ r: 3 }}
            isAnimationActive={false}
          />
        </ComposedChart>
      </ResponsiveContainer>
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
