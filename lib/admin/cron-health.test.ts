import { describe, expect, it } from "vitest"
import { classifyCronHealth, consecutiveFailures, staleAfterMs, successRate } from "./cron-health"

const DAY = 24 * 60 * 60 * 1000

describe("cron health", () => {
  const now = Date.UTC(2026, 0, 10, 12)

  it("classifies a never-run job", () => {
    expect(classifyCronHealth({ expectedEveryMs: DAY, now })).toBe("never")
  })

  it("classifies the latest failed run as failing even when an older run succeeded", () => {
    expect(
      classifyCronHealth({
        latestStatus: "failed",
        latestStartedAt: now - 60_000,
        lastSuccessAt: now - DAY,
        expectedEveryMs: DAY,
        now,
      }),
    ).toBe("failing")
  })

  it("marks a silently missing daily run as stale after two intervals plus grace", () => {
    expect(
      classifyCronHealth({
        latestStatus: "success",
        latestStartedAt: now - staleAfterMs(DAY) - 1,
        lastSuccessAt: now - staleAfterMs(DAY) - 1,
        expectedEveryMs: DAY,
        now,
      }),
    ).toBe("stale")
  })

  it("keeps a recent successful run healthy", () => {
    expect(
      classifyCronHealth({
        latestStatus: "success",
        latestStartedAt: now - 60_000,
        lastSuccessAt: now - 60_000,
        expectedEveryMs: DAY,
        now,
      }),
    ).toBe("healthy")
  })

  it("counts only the leading failure streak", () => {
    expect(consecutiveFailures(["failed", "failed", "success", "failed"])).toBe(2)
    expect(consecutiveFailures(["success", "failed"])).toBe(0)
  })

  it("returns no rate when there were no completed runs", () => {
    expect(successRate(0, 0)).toBeNull()
    expect(successRate(9, 1)).toBe(90)
    expect(successRate(2, 1)).toBe(66.7)
  })
})
