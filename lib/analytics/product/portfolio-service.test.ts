import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => {
  const cursor = {
    sort: vi.fn(),
    limit: vi.fn(),
    toArray: vi.fn(),
  }
  cursor.sort.mockReturnValue(cursor)
  cursor.limit.mockReturnValue(cursor)
  const find = vi.fn(() => cursor)
  return { cursor, find, docs: [] as Array<Record<string, unknown>> }
})

vi.mock("@/lib/db/collections", () => ({
  analyticsEventsCol: async () => ({ find: mocks.find }),
}))

import {
  getPortfolioAnalyticsBundle,
  getPortfolioProductAnalytics,
  readPortfolioProductEvents,
} from "./service"

function event(
  projectId: string,
  sessionId: string,
  timestamp: number,
  overrides: Record<string, unknown> = {},
) {
  return {
    projectId,
    kind: "page_view",
    name: "page_view",
    path: "/",
    sessionId,
    visitorId: `visitor_${sessionId}`,
    timestamp,
    ...overrides,
  }
}

describe("portfolio analytics service", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.docs.length = 0
    mocks.cursor.toArray.mockImplementation(async () => mocks.docs)
    mocks.cursor.sort.mockReturnValue(mocks.cursor)
    mocks.cursor.limit.mockReturnValue(mocks.cursor)
  })

  it("reads every application in one query and namespaces session ids", async () => {
    const now = Date.now()
    mocks.docs.push(event("p1", "shared", now - 1_000), event("p2", "shared", now - 2_000))

    const read = await readPortfolioProductEvents(["p1", "p2"], { windowDays: 30, now })

    expect(mocks.find).toHaveBeenCalledTimes(1)
    expect(mocks.find.mock.calls[0]?.[0]).toMatchObject({ projectId: { $in: ["p1", "p2"] } })
    expect(read.rows.map((row) => row.event.sessionId)).toEqual(["p1:shared", "p2:shared"])
    expect(read.sampled).toBe(false)
  })

  it("does not query the database when there are no applications", async () => {
    const read = await readPortfolioProductEvents([], { windowDays: 30 })

    expect(mocks.find).not.toHaveBeenCalled()
    expect(read.rows).toEqual([])
  })

  it("marks a capped read as sampled", async () => {
    const now = Date.now()
    mocks.docs.push(event("p1", "s1", now - 1_000), event("p1", "s2", now - 2_000))

    const read = await readPortfolioProductEvents(["p1"], { windowDays: 30, now, limit: 1 })

    expect(read.sampled).toBe(true)
    expect(read.rows).toHaveLength(1)
  })

  it("summarises the portfolio and each application from the same events", async () => {
    const now = Date.now()
    mocks.docs.push(
      event("p1", "s1", now - 1_000),
      event("p1", "s1", now - 900, { kind: "click", name: "click", path: "/", element: { label: "Buy" } }),
      event("p2", "s2", now - 800, { path: "/pricing" }),
    )

    const analytics = await getPortfolioProductAnalytics(["p1", "p2"], 30, now)

    expect(analytics.summary.sessions).toBe(2)
    expect(analytics.summary.pageViews).toBe(2)
    expect(analytics.projectsWithData).toBe(2)
    expect(analytics.byProject.map((row) => [row.projectId, row.summary.sessions])).toEqual([
      ["p1", 1],
      ["p2", 1],
    ])
  })

  it("returns a comparison, per-application deltas and all report sections in one bundle", async () => {
    const now = Date.now()
    mocks.docs.push(
      event("p1", "s1", now - 1_000),
      event("p1", "s1", now - 900, { kind: "custom", name: "signup", path: "/" }),
      event("p2", "s2", now - 800, { path: "/pricing" }),
    )

    const bundle = await getPortfolioAnalyticsBundle(["p1", "p2"], {
      windowDays: 30,
      now,
      compare: true,
      funnelSteps: [
        { type: "page", value: "/" },
        { type: "event", value: "signup" },
      ],
      timelineLimit: 5,
    })

    expect(bundle.summary.sessions).toBe(2)
    expect(bundle.previousSummary).not.toBeNull()
    expect(bundle.comparison).not.toBeNull()
    expect(bundle.byProject).toHaveLength(2)
    expect(bundle.byProject.every((row) => row.comparison !== null)).toBe(true)
    expect(bundle.funnel.steps).toHaveLength(2)
    expect(bundle.timeline.length).toBeGreaterThan(0)
    expect(bundle.projectsWithData).toBe(2)
  })

  it("keeps an application that was busy last window and quiet this one", async () => {
    const now = Date.now()
    const day = 24 * 60 * 60 * 1000
    mocks.cursor.toArray
      .mockResolvedValueOnce([event("p1", "s1", now - 1_000)])
      .mockResolvedValueOnce([event("p2", "s2", now - 30 * day - 1_000)])

    const bundle = await getPortfolioAnalyticsBundle(["p1", "p2"], {
      windowDays: 30,
      now,
      compare: true,
    })

    const quiet = bundle.byProject.find((row) => row.projectId === "p2")
    expect(quiet?.current.sessions).toBe(0)
    expect(quiet?.previous.sessions).toBe(1)
    expect(quiet?.comparison?.sessions.changePct).toBe(-100)
  })

  it("skips the previous-window read when no comparison was asked for", async () => {
    const now = Date.now()
    mocks.docs.push(event("p1", "s1", now - 1_000))

    const bundle = await getPortfolioAnalyticsBundle(["p1"], { windowDays: 30, now })

    expect(mocks.find).toHaveBeenCalledTimes(1)
    expect(bundle.previousSummary).toBeNull()
    expect(bundle.comparison).toBeNull()
    expect(bundle.byProject[0]?.comparison).toBeNull()
  })
})
