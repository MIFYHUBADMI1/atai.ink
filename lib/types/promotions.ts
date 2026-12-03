import type { ProductComparison } from "@/lib/analytics/product/insights"

/**
 * A promotion is the window a paid package runs for.
 *
 * Both kinds of growth work sold in onboarding step 4 carry one: an SEO
 * visibility package and an advertising package. The window starts when the
 * package is paid for and ends after the package's duration, and it is
 * snapshotted on the purchase so a later admin edit cannot shorten or extend
 * what the founder bought.
 *
 * The same first purchase is the analytics baseline: the page's current window
 * is compared with the same-length window ending on the day the first package
 * was bought. The baseline is fixed, so the impact keeps being measured after
 * the package's own window has ended and after a later package is bought.
 */

export const PROMOTION_DAY_MS = 24 * 60 * 60 * 1000

/** Used for a purchase written before packages carried a duration. */
export const DEFAULT_PROMOTION_DAYS = 30

export type PromotionSource = "growth_package" | "ad_package"

export interface PromotionView {
  id: string
  source: PromotionSource
  packageId: string
  packageName: string
  /** When the package was paid for. */
  purchasedAt: number
  durationDays: number
  endsAt: number
  active: boolean
  /** Whole days left, 0 once the window has ended. */
  daysLeft: number
}

export interface PromotionOverviewView {
  /** Promotions still running, newest first. */
  active: PromotionView[]
  /** Every paid promotion, newest first. */
  all: PromotionView[]
  /** The earliest paid promotion — the fixed baseline for promotion impact. */
  first: PromotionView | null
}

export interface PromotionImpactView {
  source: PromotionSource
  packageId: string
  packageName: string
  purchasedAt: number
  endsAt: number
  active: boolean
  /**
   * Length of the baseline and current windows, in whole days (at least 1).
   * The baseline window ends on `purchasedAt`.
   */
  days: number
  comparison: ProductComparison
}

export function promotionDurationDays(days: number | null | undefined): number {
  return typeof days === "number" && Number.isFinite(days) && days > 0 ? Math.floor(days) : DEFAULT_PROMOTION_DAYS
}

export function promotionEndsAt(purchasedAt: number, durationDays: number | null | undefined): number {
  return purchasedAt + promotionDurationDays(durationDays) * PROMOTION_DAY_MS
}

export function promotionDaysLeft(endsAt: number, now: number = Date.now()): number {
  return Math.max(0, Math.ceil((endsAt - now) / PROMOTION_DAY_MS))
}

export function promotionIsActive(endsAt: number, now: number = Date.now()): boolean {
  return endsAt > now
}

/** Read a package's `duration` text ("14 days") when no snapshot exists. */
export function parseDurationDays(duration: string | null | undefined): number | null {
  const match = (duration ?? "").match(/(\d+)\s*day/i)
  if (!match) return null
  const days = Number(match[1])
  return Number.isFinite(days) && days > 0 ? Math.floor(days) : null
}

export function formatPromotionDate(ms: number): string {
  return new Date(ms).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })
}

/**
 * A short, human countdown. The card shows the exact end date too, so the
 * countdown never has to carry the whole meaning on its own.
 */
export function formatPromotionCountdown(endsAt: number, now: number = Date.now()): string {
  const remaining = endsAt - now
  if (remaining <= 0) return "Ended"
  const minutes = Math.floor(remaining / 60_000)
  const days = Math.floor(minutes / (60 * 24))
  const hours = Math.floor((minutes % (60 * 24)) / 60)
  const mins = minutes % 60
  if (days > 0) return `${days}d ${hours}h left`
  if (hours > 0) return `${hours}h ${mins}m left`
  if (mins > 0) return `${mins}m left`
  return "less than a minute left"
}

export interface PromotionComparisonRange {
  current: { since: number; until: number }
  previous: { since: number; until: number }
  /** Length of each period in whole days (at least 1). */
  days: number
}

export const MAX_PROMOTION_COMPARISON_DAYS = 90

/**
 * The two equal-length periods the promotion impact compares: the page's
 * current window, and the same-length window ending on the first purchase.
 * Both sides use the same number of days, so a 7-day view is compared with the
 * 7 days before the first purchase and a 90-day view with the 90 days before
 * it. The baseline never moves when the package ends or another is bought.
 */
export function promotionBaselineRange(
  baselineAt: number,
  windowDays: number = 30,
  now: number = Date.now(),
): PromotionComparisonRange {
  const requested = Number.isFinite(windowDays) ? Math.floor(windowDays) : 30
  const days = Math.max(1, Math.min(MAX_PROMOTION_COMPARISON_DAYS, requested))
  const currentUntil = now
  const currentSince = Math.max(0, currentUntil - days * PROMOTION_DAY_MS)
  const baselineUntil = Math.max(0, Math.min(baselineAt, now))
  const baselineSince = Math.max(0, baselineUntil - days * PROMOTION_DAY_MS)
  return {
    current: { since: currentSince, until: currentUntil },
    previous: { since: baselineSince, until: baselineUntil },
    days,
  }
}
