import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  requireUser: vi.fn(),
  requireWorkspace: vi.fn(),
  actorOf: vi.fn(),
  resolveAnchor: vi.fn(),
  getProductAnalytics: vi.fn(),
  getProductEventRows: vi.fn(),
}))

vi.mock("@/lib/auth/session", () => ({ requireUser: mocks.requireUser }))
vi.mock("@/lib/business/http", () => ({ requireWorkspace: mocks.requireWorkspace, actorOf: mocks.actorOf }))
vi.mock("@/lib/connected-business/anchor", () => ({ resolveBusinessAnchorProject: mocks.resolveAnchor }))
vi.mock("@/lib/analytics/product/service", () => ({
  getProductAnalytics: mocks.getProductAnalytics,
  getProductComparison: vi.fn(),
  getProductFunnel: vi.fn(),
  getProductRetention: vi.fn(),
  getProductTimeline: vi.fn(),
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
