import { describe, expect, it } from "vitest"

import { emptyProductSummary } from "./summary"
import { collectorChecks, missingCollectorSignals } from "./diagnostics"

describe("collectorChecks", () => {
  it("treats one page view as a working snippet with missing visit signals", () => {
    const summary = {
      ...emptyProductSummary(30),
      sessions: 1,
      visitors: 1,
      pageViews: 1,
      totalEvents: 2,
      topPages: [{ path: "/", views: 1, visitors: 1, exits: 1 }],
    }

    const checks = collectorChecks(summary)
    const status = Object.fromEntries(checks.map((check) => [check.key, check.status]))

    expect(status.page_views).toBe("ok")
    expect(status.route_changes).toBe("missing")
    expect(status.clicks).toBe("missing")
    expect(status.page_leave).toBe("missing")
    expect(status.scroll).toBe("missing")
    expect(status.conversions).toBe("optional")
    expect(missingCollectorSignals(summary).map((check) => check.key)).toEqual([
      "route_changes",
      "clicks",
      "page_leave",
      "scroll",
    ])
  })

  it("accepts a complete visit and keeps conversions optional", () => {
    const summary = {
      ...emptyProductSummary(30),
      sessions: 2,
      visitors: 2,
      pageViews: 5,
      totalEvents: 20,
      topPages: [
        { path: "/", views: 3, visitors: 2, exits: 1 },
        { path: "/pricing", views: 2, visitors: 2, exits: 1 },
      ],
      topClicks: [{ label: "Start free trial", role: "button", path: "/", count: 1 }],
      medianSessionMs: 30_000,
      scroll: { samples: 2, byPage: [{ path: "/", samples: 2, averageDepth: 60 }] },
    }

    expect(missingCollectorSignals(summary)).toEqual([])
    expect(collectorChecks(summary).find((check) => check.key === "conversions")?.status).toBe("optional")
  })

  it("counts a route change even when the visit stayed on one page name", () => {
    const summary = {
      ...emptyProductSummary(30),
      sessions: 1,
      visitors: 1,
      pageViews: 2,
      totalEvents: 4,
      topPages: [{ path: "/", views: 2, visitors: 1, exits: 1 }],
    }

    expect(collectorChecks(summary).find((check) => check.key === "route_changes")?.status).toBe("ok")
  })
})
