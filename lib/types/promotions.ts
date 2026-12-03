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
 * The same window is the baseline for the analytics "promotion impact" view:
 * the period since the first promotion is compared with the same length of time
 * immediately before it.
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
  /** The earliest paid promotion — the baseline for "since your promotion". */
  first: PromotionView | null
}

export interface PromotionImpactView {
  source: PromotionSource
  packageId: string
  packageName: string
  purchasedAt: number
  endsAt: number
  active: boolean
  /** Length of the comparison period, in whole days (at least 1). */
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
 * The two equal-length periods the promotion impact compares: since the
 * purchase, and the same span immediately before it. The window is clamped to
 * the page's 90-day maximum, and a purchase from a minute ago still yields a
 * full day of "before" data rather than a divide by zero.
 */
export function promotionComparisonRange(baselineAt: number, now: number = Date.now()): PromotionComparisonRange {
  const until = now
  const since = Math.max(Math.min(baselineAt, now), until - MAX_PROMOTION_COMPARISON_DAYS * PROMOTION_DAY_MS)
  const span = Math.max(PROMOTION_DAY_MS, until - since)
  return {
    current: { since, until },
    previous: { since: since - span, until: since },
    days: Math.max(1, Math.ceil((until - since) / PROMOTION_DAY_MS)),
  }
}
