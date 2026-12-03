import { describe, expect, it } from "vitest"

import {
  formatPromotionDate,
  promotionComparisonRange,
  promotionDaysLeft,
  promotionDurationDays,
  promotionEndsAt,
  PROMOTION_DAY_MS,
} from "./promotions"

const DAY = PROMOTION_DAY_MS
const start = Date.UTC(2026, 0, 1, 9, 0, 0)

describe("promotionEndsAt", () => {
  it("adds the sold number of days to the purchase moment", () => {
    expect(promotionEndsAt(start, 30)).toBe(start + 30 * DAY)
  })

  it("falls back to the default duration for a package with no duration", () => {
    expect(promotionDurationDays(undefined)).toBe(30)
    expect(promotionDurationDays(0)).toBe(30)
    expect(promotionDurationDays(-2)).toBe(30)
    expect(promotionDurationDays(7.9)).toBe(7)
  })
})

describe("promotionDaysLeft", () => {
  it("rounds a partial day up, so the last day is still one day left", () => {
    expect(promotionDaysLeft(start + DAY, start)).toBe(1)
    expect(promotionDaysLeft(start + DAY / 2, start)).toBe(1)
    expect(promotionDaysLeft(start + 2.1 * DAY, start)).toBe(3)
  })

  it("returns zero once the window has ended", () => {
    expect(promotionDaysLeft(start, start)).toBe(0)
    expect(promotionDaysLeft(start - DAY, start)).toBe(0)
  })
})

describe("promotionComparisonRange", () => {
  it("compares the same number of days before and after the baseline", () => {
    const now = start + 10 * DAY
    const range = promotionComparisonRange(start, now)

    expect(range.days).toBe(10)
    expect(range.previous).toEqual({ since: start - 10 * DAY, until: start })
    expect(range.current).toEqual({ since: start, until: now })
  })

  it("never produces a zero-day window at the moment of purchase", () => {
    const range = promotionComparisonRange(start, start)
    expect(range.days).toBe(1)
    expect(range.previous.since).toBe(start - DAY)
  })

  it("clamps an implausibly long window to the page's maximum", () => {
    const range = promotionComparisonRange(start, start + 500 * DAY)
    expect(range.days).toBe(90)
    expect(range.current.since).toBe(start + 410 * DAY)
  })
})

describe("formatPromotionDate", () => {
  it("names the day and month without depending on the machine locale", () => {
    expect(formatPromotionDate(Date.UTC(2026, 0, 7, 12, 0, 0))).toBe("7 Jan 2026")
  })
})
