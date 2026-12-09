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

import { getMultiBusinessComparison } from "./service"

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

describe("getMultiBusinessComparison", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.docs.length = 0
    mocks.cursor.toArray.mockImplementation(async () => mocks.docs)
    mocks.cursor.sort.mockReturnValue(mocks.cursor)
    mocks.cursor.limit.mockReturnValue(mocks.cursor)
  })

  it("reads the selected businesses for the current and previous window", async () => {
    const now = Date.now()
    mocks.docs.push(
      event("p1", "s1", now - 1_000),
      event("p1", "s1", now - 900, { kind: "custom", name: "signup" }),
      event("p2", "s2", now - 800, { path: "/pricing" }),
    )

    const comparison = await getMultiBusinessComparison(["p1", "p2", "p1"], { windowDays: 30, now })

    expect(mocks.find).toHaveBeenCalledTimes(2)
    expect(mocks.find.mock.calls[0]?.[0]).toMatchObject({ projectId: { $in: ["p1", "p2"] } })
    expect(comparison.rows.map((row) => row.projectId)).toEqual(["p1", "p2"])
    expect(comparison.totals.sessions).toBe(2)
    expect(comparison.projectsWithData).toBe(2)
    expect(comparison.windowDays).toBe(30)
  })

  it("keeps a selected business that has no events", async () => {
    const now = Date.now()
    mocks.docs.push(event("p1", "s1", now - 1_000))

    const comparison = await getMultiBusinessComparison(["p1", "quiet"], { windowDays: 30, now })

    expect(comparison.rows.map((row) => row.projectId)).toEqual(["p1", "quiet"])
    expect(comparison.rows[1]?.current.sessions).toBe(0)
    expect(comparison.projectsWithData).toBe(1)
  })

  it("does not query the database for an empty selection", async () => {
    const comparison = await getMultiBusinessComparison([], { windowDays: 7 })

    expect(mocks.find).not.toHaveBeenCalled()
    expect(comparison.rows).toEqual([])
    expect(comparison.totals.sessions).toBe(0)
    expect(comparison.windowDays).toBe(7)
  })

  it("uses the previous read for per-business deltas", async () => {
    const now = Date.now()
    const day = 24 * 60 * 60 * 1000
    mocks.cursor.toArray
      .mockResolvedValueOnce([event("p1", "s1", now - 1_000)])
      .mockResolvedValueOnce([event("p1", "old", now - 30 * day - 1_000)])

    const comparison = await getMultiBusinessComparison(["p1"], { windowDays: 30, now })

    expect(comparison.rows[0]?.current.sessions).toBe(1)
    expect(comparison.rows[0]?.previous.sessions).toBe(1)
    expect(comparison.rows[0]?.comparison.sessions.changePct).toBe(0)
  })
})
