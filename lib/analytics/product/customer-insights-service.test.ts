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

import { getCustomerInsights, getCustomerPersonTimeline } from "./customer-insights-service"

const DAY = 24 * 60 * 60 * 1000

function event(
  projectId: string,
  userId: string,
  timestamp: number,
  overrides: Record<string, unknown> = {},
) {
  return {
    projectId,
    kind: "page_view",
    name: "page_view",
    path: "/",
    sessionId: `${userId}-session`,
    userId,
    timestamp,
    ...overrides,
  }
}

describe("customer insights service", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.docs.length = 0
    mocks.cursor.toArray.mockReset()
    mocks.cursor.sort.mockReturnValue(mocks.cursor)
    mocks.cursor.limit.mockReturnValue(mocks.cursor)
  })

  it("reads the current and previous windows to separate new from returning", async () => {
    const now = Date.UTC(2026, 5, 1, 12)
    mocks.cursor.toArray
      .mockResolvedValueOnce([
        event("p1", "returning", now - 2 * DAY),
        event("p1", "new", now - 1 * DAY),
      ])
      .mockResolvedValueOnce([event("p1", "returning", now - 20 * DAY)])

    const insights = await getCustomerInsights(["p1", "p1"], { window: 30, now })

    expect(mocks.find).toHaveBeenCalledTimes(2)
    expect(insights.health.activePeople).toBe(2)
    expect(insights.health.newPeople).toBe(1)
    expect(insights.health.returningPeople).toBe(1)
    expect(insights.windowDays).toBe(30)
  })

  it("returns a person timeline ordered oldest to newest", async () => {
    const now = Date.UTC(2026, 5, 1, 12)
    mocks.cursor.toArray.mockResolvedValueOnce([
      event("p1", "alice", now - 1 * DAY, { name: "create_report", kind: "custom" }),
      event("p1", "alice", now - 2 * DAY, { name: "signup", kind: "custom" }),
      event("p1", "bob", now - 1 * DAY),
    ])

    const timeline = await getCustomerPersonTimeline(["p1"], "p1:u:alice", { window: 30, now })

    expect(timeline?.person.id).toBe("alice")
    expect(timeline?.events.map((item) => item.name)).toEqual(["signup", "create_report"])
  })

  it("returns null for a person who is not in the window", async () => {
    mocks.cursor.toArray.mockResolvedValueOnce([event("p1", "alice", Date.now())])

    const timeline = await getCustomerPersonTimeline(["p1"], "p1:u:missing", { window: 30 })

    expect(timeline).toBeNull()
  })

  it("does not query the database when there are no applications", async () => {
    const insights = await getCustomerInsights([], { window: 7, now: Date.UTC(2026, 5, 1) })

    expect(mocks.find).not.toHaveBeenCalled()
    expect(insights.window).toBe(7)
    expect(insights.health.activePeople).toBe(0)
  })
})
