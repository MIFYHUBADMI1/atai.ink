/**
 * Pure retention-matrix maths. The read model already knows who came back; this
 * module only decides how a cohort key, a period and an average are shown.
 */

import type { ProductRetention } from "@/lib/analytics/product/insights"

export const DAY_MS = 86_400_000

export interface CohortDate {
  /** Start of the cohort in UTC milliseconds, or null when the key is not a date. */
  ms: number | null
  /** Human label: "Nov 30, 2026", "Week 20, 2026", or the raw key. */
  label: string
}

const DATE_KEY = /^(\d{4})-(\d{2})-(\d{2})$/
const WEEK_KEY = /^(\d{4})-W(\d{2})$/

export function formatCohortDay(ms: number): string {
  return new Date(ms).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  })
}

/** Accepts the `YYYY-MM-DD` keys the builder writes, plus legacy `YYYY-Www` keys. */
export function parseCohort(key: string): CohortDate {
  const date = DATE_KEY.exec(key)
  if (date) {
    const ms = Date.UTC(Number(date[1]), Number(date[2]) - 1, Number(date[3]))
    return { ms, label: formatCohortDay(ms) }
  }

  const week = WEEK_KEY.exec(key)
  if (week) {
    const year = Number(week[1])
    const weekNumber = Number(week[2])
    const january4 = Date.UTC(year, 0, 4)
    const weekOneMonday = january4 - ((new Date(january4).getUTCDay() + 6) % 7) * DAY_MS
    const ms = weekOneMonday + (weekNumber - 1) * 7 * DAY_MS
    return { ms, label: `Week ${weekNumber}, ${year}` }
  }

  return { ms: null, label: key }
}

export function periodMsFor(unit: ProductRetention["unit"]): number {
  return (unit === "week" ? 7 : 1) * DAY_MS
}

/** The first moment of a period — the date that decides whether it has started. */
export function periodStart(meta: CohortDate, index: number, unit: ProductRetention["unit"]): number | null {
  return meta.ms === null ? null : meta.ms + index * periodMsFor(unit)
}

export function isFuturePeriod(meta: CohortDate, index: number, unit: ProductRetention["unit"], now: number): boolean {
  const start = periodStart(meta, index, unit)
  return start !== null && start > now
}

export function retentionRate(retained: number, users: number): number {
  if (users <= 0) return 0
  return Math.max(0, Math.min(1, retained / users))
}

export function periodLabel(unit: ProductRetention["unit"], index: number): string {
  if (index === 0) return "Initial visit (P0)"
  return unit === "week" ? `Week ${index} after first visit` : `Day ${index} after first visit`
}

export interface RetentionAverage {
  /** 0–1 average across the cohorts that have reached this period. */
  rate: number
  cohorts: number
}

/**
 * Each period averages only the cohorts that have actually reached it, so a
 * young cohort does not drag P5 down to zero just because P5 has not happened.
 */
export function retentionAverages(retention: ProductRetention, now: number): Array<RetentionAverage | null> {
  return Array.from({ length: retention.periods }, (_, index) => {
    let sum = 0
    let count = 0
    for (const cohort of retention.cohorts) {
      if (cohort.users <= 0) continue
      const meta = parseCohort(cohort.cohort)
      if (isFuturePeriod(meta, index, retention.unit, now)) continue
      sum += retentionRate(cohort.retained[index] ?? 0, cohort.users)
      count += 1
    }
    return count > 0 ? { rate: sum / count, cohorts: count } : null
  })
}

export function averageCohortSize(retention: ProductRetention): number {
  if (retention.cohorts.length === 0) return 0
  const total = retention.cohorts.reduce((sum, cohort) => sum + cohort.users, 0)
  return Math.round(total / retention.cohorts.length)
}

export interface RetentionCurvePoint {
  label: string
  /** Average percentage, or null when no cohort has reached the period. */
  value: number | null
  cohorts: number
}

export function retentionCurve(retention: ProductRetention, now: number): RetentionCurvePoint[] {
  return retentionAverages(retention, now).map((average, index) => ({
    label: `P${index}`,
    value: average ? Math.round(average.rate * 1000) / 10 : null,
    cohorts: average?.cohorts ?? 0,
  }))
}

export interface RetentionTileStyle {
  "--retention-tile": string
  "--retention-tile-dark": string
}

/**
 * Emerald ramp with a deliberate step at 50%: below it the tile stays pale (or
 * very dark in dark mode) and carries dark/light text; above it the tile is deep
 * enough that bold white text stays legible.
 */
export function retentionTileStyle(rate: number): RetentionTileStyle {
  const clamped = Math.max(0, Math.min(1, rate))
  const high = clamped >= 0.5
  const t = high ? (clamped - 0.5) / 0.5 : clamped / 0.5
  const light = high ? 40 - 12 * t : 96 - 30 * t
  const dark = high ? 28 + 8 * t : 16 + 10 * t
  return {
    "--retention-tile": `hsl(160 62% ${light.toFixed(1)}%)`,
    "--retention-tile-dark": `hsl(162 52% ${dark.toFixed(1)}%)`,
  }
}

export function retentionPercent(rate: number): number {
  return Math.round(rate * 100)
}
