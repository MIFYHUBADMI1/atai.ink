import { describe, expect, it } from "vitest"

import { buildAgentAlerts } from "./admin"

const NOW = 1_700_000_000_000
const HOUR = 60 * 60 * 1000

function healthy() {
  return {
    now: NOW,
    lastSweepAt: NOW - HOUR,
    lastSweepError: null,
    recentErrorCount: 0,
    paused: 0,
  }
}

describe("buildAgentAlerts", () => {
  it("stays quiet when the scheduler is fresh and nothing is paused", () => {
    expect(buildAgentAlerts(healthy())).toEqual([])
  })

  it("warns when the last sweep failed", () => {
    const alerts = buildAgentAlerts({ ...healthy(), lastSweepError: "provider timeout" })
    expect(alerts).toHaveLength(1)
    expect(alerts[0]).toMatchObject({ level: "warning", code: "sweep_failed" })
    expect(alerts[0].message).toContain("provider timeout")
  })

  it("warns when no sweep has run in 26 hours", () => {
    expect(buildAgentAlerts({ ...healthy(), lastSweepAt: NOW - 27 * HOUR }).map((alert) => alert.code)).toEqual([
      "sweep_stale",
    ])
    expect(buildAgentAlerts({ ...healthy(), lastSweepAt: null }).map((alert) => alert.code)).toEqual(["sweep_stale"])
  })

  it("warns at five recent errors and not below", () => {
    expect(buildAgentAlerts({ ...healthy(), recentErrorCount: 4 })).toEqual([])
    expect(buildAgentAlerts({ ...healthy(), recentErrorCount: 5 }).map((alert) => alert.code)).toEqual(["errors"])
  })

  it("reports paused agents as information, not a warning", () => {
    const alerts = buildAgentAlerts({ ...healthy(), paused: 2 })
    expect(alerts).toHaveLength(1)
    expect(alerts[0]).toMatchObject({ level: "info", code: "paused" })
    expect(alerts[0].message).toContain("2 agents are paused")
  })
})
