import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  requireUser: vi.fn(),
  requireWorkspace: vi.fn(),
  actorOf: vi.fn(),
  resolveAnchor: vi.fn(),
  getProductAnalytics: vi.fn(),
  getProductComparison: vi.fn(),
  getProductFunnel: vi.fn(),
  getProductRetention: vi.fn(),
  getProductTimeline: vi.fn(),
  getProductEventRows: vi.fn(),
}))

vi.mock("@/lib/auth/session", () => ({ requireUser: mocks.requireUser }))
vi.mock("@/lib/business/http", () => ({ requireWorkspace: mocks.requireWorkspace, actorOf: mocks.actorOf }))
vi.mock("@/lib/connected-business/anchor", () => ({ resolveBusinessAnchorProject: mocks.resolveAnchor }))
vi.mock("@/lib/analytics/product/service", () => ({
  getProductAnalytics: mocks.getProductAnalytics,
  getProductComparison: mocks.getProductComparison,
  getProductFunnel: mocks.getProductFunnel,
  getProductRetention: mocks.getProductRetention,
  getProductTimeline: mocks.getProductTimeline,
  getProductEventRows: mocks.getProductEventRows,
}))

import { GET } from "./route"

describe("GET /api/businesses/[businessId]/analytics", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.requireUser.mockResolvedValue({ id: "member_1" })
    mocks.requireWorkspace.mockResolvedValue(undefined)
    mocks.actorOf.mockReturnValue({ userId: "member_1" })
    mocks.resolveAnchor.mockResolvedValue({ project: { id: "anchor_1" }, ownerId: "owner_1" })
    mocks.getProductAnalytics.mockResolvedValue({ windowDays: 30, sessions: 1, visitors: 1 })
    mocks.getProductEventRows.mockResolvedValue({ sampled: false, since: 0, until: 1, windowDays: 30, events: [] })
  })

  it("authorises the member and reads through the anchor project", async () => {
    const response = await GET(new Request("https://atai.ink/api/businesses/biz_1/analytics"), {
      params: Promise.resolve({ businessId: "biz_1" }),
    })
    expect(response.status).toBe(200)
    expect(mocks.resolveAnchor).toHaveBeenCalledWith({
      businessId: "biz_1",
      actor: { userId: "member_1" },
      permission: "growth.read",
    })
    expect(mocks.getProductAnalytics).toHaveBeenCalledWith("anchor_1", 30, expect.any(Number), {})
  })

  it("returns the comparison, funnel, retention and timeline the live view polls", async () => {
    mocks.getProductComparison.mockResolvedValue({
      current: { sessions: 1 },
      previous: { sessions: 0 },
      comparison: { sessions: { current: 1, previous: 0, changePct: null } },
    })
    mocks.getProductFunnel.mockResolvedValue({ steps: [{ label: "/", reached: 1 }], overallConversionRate: 1, scope: "session", sampled: false })
    mocks.getProductRetention.mockResolvedValue({ unit: "week", periods: 6, cohorts: [], sampled: false })
    mocks.getProductTimeline.mockResolvedValue([{ sessionId: "s1", events: [] }])

    const response = await GET(
      new Request(
        "https://atai.ink/api/businesses/biz_1/analytics?windowDays=7&compare=1&funnel=page%3A%2F%2Cevent%3Asignup&retention=week%3A6&timeline=12&scope=session",
      ),
      { params: Promise.resolve({ businessId: "biz_1" }) },
    )
    const body = (await response.json()) as { data: Record<string, unknown> }

    expect(response.status).toBe(200)
    expect(body.data.comparison).toEqual({ sessions: { current: 1, previous: 0, changePct: null } })
    expect(body.data.funnel).toMatchObject({ scope: "session", sampled: false })
    expect(body.data.retention).toMatchObject({ unit: "week", periods: 6 })
    expect(body.data.timeline).toHaveLength(1)
    expect(mocks.getProductFunnel).toHaveBeenCalledWith(
      "anchor_1",
      [
        { type: "page", value: "/" },
        { type: "event", value: "signup" },
      ],
      { windowDays: 7, filter: {}, scope: "session" },
    )
    expect(mocks.getProductRetention).toHaveBeenCalledWith("anchor_1", {
      windowDays: 7,
      filter: {},
      unit: "week",
      periods: 6,
    })
    expect(mocks.getProductTimeline).toHaveBeenCalledWith("anchor_1", {
      windowDays: 7,
      filter: {},
      limit: 12,
    })
  })

  it("answers a missing business as 404, not as an empty chart", async () => {
    mocks.resolveAnchor.mockRejectedValue(new Error("BUSINESS_NOT_FOUND"))
    const response = await GET(new Request("https://atai.ink/api/businesses/biz_1/analytics"), {
      params: Promise.resolve({ businessId: "biz_1" }),
    })
    expect(response.status).toBe(404)
    expect(mocks.getProductAnalytics).not.toHaveBeenCalled()
  })

  it("names the business, never the anchor, in the CSV export", async () => {
    const response = await GET(new Request("https://atai.ink/api/businesses/biz_1/analytics?format=csv"), {
      params: Promise.resolve({ businessId: "biz_1" }),
    })
    expect(response.status).toBe(200)
    expect(response.headers.get("content-disposition")).toContain("atai-analytics-biz_1.csv")
    expect(response.headers.get("content-disposition")).not.toContain("anchor_1")
  })
})
