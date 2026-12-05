import type { ProductFunnelStep } from "./insights"
import type { ProductSummary } from "./summary"

/** Clamp a page's `?windowDays=` to the range every analytics read supports. */
export function parseAnalyticsWindow(raw?: string | null): number {
  const value = Number(raw ?? 30)
  return Number.isFinite(value) ? Math.max(1, Math.min(90, Math.floor(value))) : 30
}

/** Parse the `unit:periods` retention parameter used by the analytics pages. */
export function parseRetention(raw?: string | null): { unit: "day" | "week"; periods: number } {
  const [unit, periods] = (raw ?? "week:6").split(":")
  const parsed = Number(periods ?? 6)
  return {
    unit: unit === "day" ? "day" : "week",
    periods: Number.isFinite(parsed) ? Math.max(1, Math.min(12, Math.floor(parsed))) : 6,
  }
}

/**
 * A useful starting funnel when the founder has not chosen one: the busiest
 * entry page, then the first recorded conversion events (or `signup`).
 */
export function defaultFunnel(summary: ProductSummary): ProductFunnelStep[] {
  const start = summary.entryPages[0]?.path ?? summary.topPages[0]?.path ?? "/"
  const conversionNames = summary.conversions.slice(0, 2).map((conversion) => conversion.name)
  const events = conversionNames.length > 0 ? conversionNames : [summary.customEvents[0]?.name ?? "signup"]
  return [{ type: "page", value: start }, ...events.map((value) => ({ type: "event" as const, value }))]
}
