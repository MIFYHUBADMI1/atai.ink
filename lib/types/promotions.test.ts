import { describe, expect, it } from "vitest"

import {
  formatPromotionDate,
  promotionBaselineRange,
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

describe("promotionBaselineRange", () => {
  it("compares the current window with the same window ending on the first purchase", () => {
    const now = start + 40 * DAY
    const range = promotionBaselineRange(start, 30, now)

    expect(range.days).toBe(30)
    expect(range.current).toEqual({ since: now - 30 * DAY, until: now })
    expect(range.previous).toEqual({ since: start - 30 * DAY, until: start })
  })

  it("keeps both sides the same length when the view changes", () => {
    const range = promotionBaselineRange(start, 7, start + 90 * DAY)
    expect(range.days).toBe(7)
    expect(range.current.until - range.current.since).toBe(7 * DAY)
    expect(range.previous.until - range.previous.since).toBe(7 * DAY)
  })

  it("clamps an implausibly long window to the page's maximum", () => {
    const range = promotionBaselineRange(start, 500, start + 500 * DAY)
    expect(range.days).toBe(90)
    expect(range.current.since).toBe(start + 410 * DAY)
    expect(range.previous.since).toBe(start - 90 * DAY)
  })

  it("never produces a negative window near the epoch", () => {
    const range = promotionBaselineRange(DAY / 2, 30, DAY)
    expect(range.previous.since).toBe(0)
    expect(range.current.since).toBe(0)
  })
})

describe("formatPromotionDate", () => {
  it("names the day and month without depending on the machine locale", () => {
    expect(formatPromotionDate(Date.UTC(2026, 0, 7, 12, 0, 0))).toBe("7 Jan 2026")
  })
})
