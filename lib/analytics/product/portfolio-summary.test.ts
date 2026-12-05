import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({ analyticsEventsCol: vi.fn() }))

vi.mock("@/lib/db/collections", () => ({ analyticsEventsCol: mocks.analyticsEventsCol }))

import { getPortfolioAnalyticsSummary } from "./service"

const DAY_MS = 24 * 60 * 60 * 1000

describe("getPortfolioAnalyticsSummary", () => {
  beforeEach(() => vi.clearAllMocks())

  it("returns zero without querying when there are no projects", async () => {
    const summary = await getPortfolioAnalyticsSummary([])

    expect(summary).toEqual({ sessions: 0, pageViews: 0, windowDays: 30, projects: 0 })
    expect(mocks.analyticsEventsCol).not.toHaveBeenCalled()
  })

  it("dedupes projects and reads one aggregate", async () => {
    const toArray = vi.fn().mockResolvedValue([{ sessions: 12, pageViews: 34 }])
    const aggregate = vi.fn(() => ({ toArray }))
    mocks.analyticsEventsCol.mockResolvedValue({ aggregate })

    const summary = await getPortfolioAnalyticsSummary(["p1", "p1", "p2"], 7, 1_000)

    expect(summary).toEqual({ sessions: 12, pageViews: 34, windowDays: 7, projects: 2 })
    expect(aggregate).toHaveBeenCalledTimes(1)
    const pipeline = aggregate.mock.calls[0][0] as Array<Record<string, unknown>>
    expect(pipeline[0]).toEqual({
      $match: {
        projectId: { $in: ["p1", "p2"] },
        timestamp: { $gte: 1_000 - 7 * DAY_MS, $lte: 1_000 },
      },
    })
  })

  it("returns zero when the aggregate has no row", async () => {
    mocks.analyticsEventsCol.mockResolvedValue({
      aggregate: () => ({ toArray: async () => [] }),
    })

    expect(await getPortfolioAnalyticsSummary(["p1"])).toEqual({
      sessions: 0,
      pageViews: 0,
      windowDays: 30,
      projects: 1,
    })
  })
})
