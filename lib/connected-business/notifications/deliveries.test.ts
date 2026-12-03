import { describe, expect, it } from "vitest"

import { isoWeekKey } from "./deliveries"

describe("isoWeekKey", () => {
  it("names the ISO week, not the calendar week", () => {
    expect(isoWeekKey(Date.UTC(2026, 0, 1))).toBe("2026-W01")
    expect(isoWeekKey(Date.UTC(2026, 11, 3))).toBe("2026-W49")
  })

  it("keeps Monday and the following Sunday in the same week", () => {
    const monday = Date.UTC(2026, 10, 30)
    const sunday = Date.UTC(2026, 11, 6)
    expect(isoWeekKey(monday)).toBe(isoWeekKey(sunday))
  })
})
