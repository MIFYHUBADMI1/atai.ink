import { describe, expect, it } from "vitest"

import type { ProductRetention } from "@/lib/analytics/product/insights"

import {
  averageCohortSize,
  isFuturePeriod,
  parseCohort,
  periodLabel,
  periodStart,
  retentionAverages,
  retentionCurve,
  retentionPercent,
  retentionRate,
  retentionTileStyle,
} from "./retention-view"

const NOW = Date.UTC(2026, 11, 1)

const retention: ProductRetention = {
  unit: "week",
  periods: 3,
  sampled: false,
  cohorts: [
    { cohort: "2026-11-02", users: 4, retained: [4, 2, 1] },
    { cohort: "2026-11-09", users: 2, retained: [2, 1, 0] },
  ],
}

describe("parseCohort", () => {
  it("formats a date key the way the matrix shows it", () => {
    expect(parseCohort("2026-11-30")).toEqual({ ms: Date.UTC(2026, 10, 30), label: "Nov 30, 2026" })
  })

  it("still understands a legacy ISO week key", () => {
    expect(parseCohort("2026-W20").label).toBe("Week 20, 2026")
    expect(parseCohort("2026-W20").ms).toBe(Date.UTC(2026, 4, 11))
  })

  it("keeps an unknown key instead of inventing a date", () => {
    expect(parseCohort("unknown")).toEqual({ ms: null, label: "unknown" })
  })
})

describe("periods", () => {
  it("starts a weekly period seven days after the cohort", () => {
    const meta = parseCohort("2026-11-30")
    expect(periodStart(meta, 0, "week")).toBe(Date.UTC(2026, 10, 30))
    expect(periodStart(meta, 1, "week")).toBe(Date.UTC(2026, 11, 7))
  })

  it("treats a period that has not started as future, not as churn", () => {
    const meta = parseCohort("2026-11-30")
    expect(isFuturePeriod(meta, 0, "week", NOW)).toBe(false)
    expect(isFuturePeriod(meta, 1, "week", NOW)).toBe(true)
    expect(isFuturePeriod(meta, 5, "week", NOW)).toBe(true)
  })

  it("labels the first period as the initial visit", () => {
    expect(periodLabel("week", 0)).toBe("Initial visit (P0)")
    expect(periodLabel("week", 2)).toBe("Week 2 after first visit")
    expect(periodLabel("day", 2)).toBe("Day 2 after first visit")
  })
})

describe("retentionAverages", () => {
  it("averages only the cohorts that have reached the period", () => {
    const averages = retentionAverages(retention, NOW)
    expect(averages[0]).toEqual({ rate: 1, cohorts: 2 })
    expect(averages[1]).toEqual({ rate: 0.5, cohorts: 2 })
    expect(averages[2]).toEqual({ rate: 0.125, cohorts: 2 })
  })

  it("returns null for a period no cohort has reached", () => {
    const young: ProductRetention = {
      unit: "week",
      periods: 3,
      sampled: false,
      cohorts: [{ cohort: "2026-11-30", users: 2, retained: [2, 0, 0] }],
    }
    const averages = retentionAverages(young, NOW)
    expect(averages[0]).toEqual({ rate: 1, cohorts: 1 })
    expect(averages[1]).toBeNull()
    expect(averages[2]).toBeNull()
  })

  it("skips a cohort with no visitors", () => {
    const empty: ProductRetention = {
      unit: "week",
      periods: 1,
      sampled: false,
      cohorts: [{ cohort: "2026-11-02", users: 0, retained: [0] }],
    }
    expect(retentionAverages(empty, NOW)).toEqual([null])
  })
})

describe("retentionCurve", () => {
  it("turns the averages into percentages with their cohort counts", () => {
    expect(retentionCurve(retention, NOW)).toEqual([
      { label: "P0", value: 100, cohorts: 2 },
      { label: "P1", value: 50, cohorts: 2 },
      { label: "P2", value: 12.5, cohorts: 2 },
    ])
  })
})

describe("tile styling", () => {
  it("keeps low retention pale and makes high retention deep enough for white text", () => {
    const low = retentionTileStyle(0.1)["--retention-tile"]
    const mid = retentionTileStyle(0.5)["--retention-tile"]
    const high = retentionTileStyle(1)["--retention-tile"]
    expect(parseFloat(mid.match(/([\d.]+)%\)/)![1])).toBeLessThan(parseFloat(low.match(/([\d.]+)%\)/)![1]))
    expect(parseFloat(high.match(/([\d.]+)%\)/)![1])).toBeLessThan(parseFloat(mid.match(/([\d.]+)%\)/)![1]))
  })

  it("gives dark mode its own ramp", () => {
    expect(retentionTileStyle(0.2)["--retention-tile-dark"]).not.toBe(retentionTileStyle(0.2)["--retention-tile"])
  })
})

describe("small maths", () => {
  it("clamps a rate and rounds a percentage", () => {
    expect(retentionRate(2, 4)).toBe(0.5)
    expect(retentionRate(9, 4)).toBe(1)
    expect(retentionRate(1, 0)).toBe(0)
    expect(retentionPercent(0.125)).toBe(13)
  })

  it("averages the cohort size", () => {
    expect(averageCohortSize(retention)).toBe(3)
    expect(averageCohortSize({ ...retention, cohorts: [] })).toBe(0)
  })
})
