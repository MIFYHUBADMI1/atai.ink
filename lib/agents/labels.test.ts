import { describe, expect, it } from "vitest"
import {
  AGENT_KINDS,
  AGENT_SCHEDULES,
  MAX_INTERVAL_HOURS,
  MIN_INTERVAL_HOURS,
  isRecurring,
  nextRunAtFor,
  normalizeIntervalHours,
  scheduleLabel,
} from "./labels"

const HOUR = 60 * 60 * 1000
const FROM = 1_700_000_000_000

describe("agent labels", () => {
  it("offers five kinds and five schedules", () => {
    expect(AGENT_KINDS).toEqual(["start", "scout", "optimize", "watch", "brief"])
    expect(AGENT_SCHEDULES).toEqual(["manual", "hourly", "daily", "weekly", "custom"])
  })
})

describe("nextRunAtFor", () => {
  it("never schedules a manual agent", () => {
    expect(nextRunAtFor("manual", FROM)).toBeNull()
    expect(isRecurring("manual")).toBe(false)
  })

  it("adds the fixed interval", () => {
    expect(nextRunAtFor("hourly", FROM)).toBe(FROM + HOUR)
    expect(nextRunAtFor("daily", FROM)).toBe(FROM + 24 * HOUR)
    expect(nextRunAtFor("weekly", FROM)).toBe(FROM + 7 * 24 * HOUR)
  })

  it("uses a validated custom interval", () => {
    expect(nextRunAtFor("custom", FROM, 6)).toBe(FROM + 6 * HOUR)
    expect(isRecurring("custom")).toBe(true)
  })

  it("falls back to a day when a custom interval is missing or invalid", () => {
    expect(nextRunAtFor("custom", FROM)).toBe(FROM + 24 * HOUR)
    expect(nextRunAtFor("custom", FROM, 0)).toBe(FROM + 24 * HOUR)
    expect(nextRunAtFor("custom", FROM, MAX_INTERVAL_HOURS + 1)).toBe(FROM + 24 * HOUR)
  })
})

describe("normalizeIntervalHours", () => {
  it("accepts whole hours in range", () => {
    expect(normalizeIntervalHours(1)).toBe(1)
    expect(normalizeIntervalHours("12")).toBe(12)
    expect(normalizeIntervalHours(MAX_INTERVAL_HOURS)).toBe(MAX_INTERVAL_HOURS)
    expect(normalizeIntervalHours(6.4)).toBe(6)
  })

  it("rejects out-of-range and non-numeric values", () => {
    expect(normalizeIntervalHours(MIN_INTERVAL_HOURS - 1)).toBeNull()
    expect(normalizeIntervalHours(MAX_INTERVAL_HOURS + 1)).toBeNull()
    expect(normalizeIntervalHours("soon")).toBeNull()
    expect(normalizeIntervalHours(undefined)).toBeNull()
    expect(normalizeIntervalHours(Number.NaN)).toBeNull()
  })
})

describe("scheduleLabel", () => {
  it("describes a custom interval in hours or days", () => {
    expect(scheduleLabel("custom", 1)).toBe("Every hour")
    expect(scheduleLabel("custom", 6)).toBe("Every 6 hours")
    expect(scheduleLabel("custom", 24)).toBe("Every 1 day")
    expect(scheduleLabel("custom", 72)).toBe("Every 3 days")
    expect(scheduleLabel("custom", 168)).toBe("Every 7 days")
    expect(scheduleLabel("custom")).toBe("Every 1 day")
  })

  it("uses the fixed label for the others", () => {
    expect(scheduleLabel("hourly")).toBe("Every hour")
    expect(scheduleLabel("manual")).toBe("Only when I run it")
  })
})
