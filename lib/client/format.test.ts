import { formatLocalDate, formatLocalDateTime } from "./format"
import { describe, expect, it } from "vitest"

import { formatCompactMoney, formatCompactNumber, formatNumber, formatTimestamp } from "./format"

/**
 * These pin the locale and timezone. The failure they prevent is not cosmetic:
 * an unpinned `toLocaleString()` renders differently on the server and in a
 * `de-DE`/far-east browser, which is a hydration mismatch on every business
 * page that shows a date or a credit count.
 */
describe("formatCompactNumber", () => {
  it("keeps small counts exact and shortens large ones", () => {
    expect(formatCompactNumber(999)).toBe("999")
    expect(formatCompactNumber(382_200, { plus: true })).toBe("382.2K+")
    expect(formatCompactNumber(2_890_000, { plus: true })).toBe("2.89M+")
    expect(formatCompactNumber(5_600_000, { plus: true })).toBe("5.6M+")
    expect(formatCompactNumber(12_800_000, { plus: true })).toBe("12.8M+")
    expect(formatCompactNumber(1_240_000_000, { plus: true })).toBe("1.24B+")
  })
})

describe("formatCompactMoney", () => {
  it("uses a currency symbol, keeps cents for small amounts and compacts millions", () => {
    expect(formatCompactMoney(1_999, "USD")).toBe("$19.99")
    expect(formatCompactMoney(289_000_000, "USD")).toBe("$2.89M")
    expect(formatCompactMoney(289_000_000, "USD", { plus: true })).toBe("$2.89M+")
    expect(formatCompactMoney(1_999, "EUR")).toBe("€19.99")
    expect(formatCompactMoney(1_999, "JPY")).toBe("JPY 19.99")
    expect(formatCompactMoney(null, "USD")).toBe("—")
  })
})

describe("formatNumber", () => {
  it("uses en-US grouping regardless of the runtime locale", () => {
    expect(formatNumber(1_234_567)).toBe("1,234,567")
    expect(formatNumber(1_000)).toBe("1,000")
    expect(formatNumber(0)).toBe("0")
  })

  it("renders a dash for missing or non-finite values", () => {
    expect(formatNumber(null)).toBe("—")
    expect(formatNumber(undefined)).toBe("—")
    expect(formatNumber(Number.NaN)).toBe("—")
  })
})

describe("formatTimestamp", () => {
  it("formats in UTC, not the browser's timezone", () => {
    // 1970-01-01T00:00:00Z is 1970-01-01 in UTC and 1969-12-31 west of it.
    expect(formatTimestamp(0)).toContain("Jan 1, 1970")
    expect(formatTimestamp(Date.UTC(2026, 10, 25, 11, 46))).toContain("Nov 25, 2026")
  })

  it("returns an empty string for missing or invalid input", () => {
    expect(formatTimestamp(null)).toBe("")
    expect(formatTimestamp(undefined)).toBe("")
    expect(formatTimestamp("not-a-date")).toBe("")
  })
})

describe("local formatting", () => {
  it("formats a date and a date-time for the viewer's own clock", () => {
    expect(formatLocalDate("2026-11-21T12:00:00.000Z")).not.toBe("")
    expect(formatLocalDateTime("2026-11-21T12:00:00.000Z")).toMatch(/2026/)
  })

  it("returns an empty string for a missing or invalid value", () => {
    expect(formatLocalDate(null)).toBe("")
    expect(formatLocalDateTime(undefined)).toBe("")
    expect(formatLocalDate("not a date")).toBe("")
  })
})
