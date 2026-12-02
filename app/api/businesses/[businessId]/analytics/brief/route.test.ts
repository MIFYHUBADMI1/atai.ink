import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  requireUser: vi.fn(),
  requireWorkspace: vi.fn(),
  actorOf: vi.fn(),
  anchor: vi.fn(),
  hostname: vi.fn(),
  getBusiness: vi.fn(),
  analytics: vi.fn(),
}))

vi.mock("@/lib/auth/session", () => ({ requireUser: mocks.requireUser }))
vi.mock("@/lib/business/http", () => ({ requireWorkspace: mocks.requireWorkspace, actorOf: mocks.actorOf }))
vi.mock("@/lib/business/service", () => ({ getBusiness: mocks.getBusiness }))
vi.mock("@/lib/connected-business/anchor", () => ({
  resolveBusinessAnchorProject: mocks.anchor,
  verifiedHostnameForBusiness: mocks.hostname,
}))
vi.mock("@/lib/analytics/product/service", () => ({ getProductAnalytics: mocks.analytics }))

import { emptyProductSummary } from "@/lib/analytics/product/summary"

import { GET } from "./route"

const summary = {
  ...emptyProductSummary(30),
  sessions: 6,
  pageViews: 24,
  pagesPerSession: 4,
  engagement: {
    ...emptyProductSummary(30).engagement,
    topRageTargets: [{ label: "Try again", path: "/troubleshooting/layout-breaks-on-mobile", count: 7 }],
  },
}

const request = (query = "?windowDays=30") =>
  new Request(`https://atai.ink/api/businesses/biz_1/analytics/brief${query}`)
const context = () => ({ params: Promise.resolve({ businessId: "biz_1" }) })

describe("GET /api/businesses/[businessId]/analytics/brief", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.requireUser.mockResolvedValue({ id: "member_1", emailVerified: true })
    mocks.requireWorkspace.mockResolvedValue(undefined)
    mocks.actorOf.mockReturnValue({ userId: "member_1" })
    mocks.anchor.mockResolvedValue({ project: { id: "anchor_1" }, ownerId: "owner_1" })
    mocks.hostname.mockResolvedValue("study.atai.ink")
    mocks.getBusiness.mockResolvedValue({ id: "biz_1", name: "Study" })
    mocks.analytics.mockResolvedValue(summary)
  })

  it("serves the same snapshot the chat quotes, as a download", async () => {
    const response = await GET(request(), context())

    expect(response.status).toBe(200)
    expect(response.headers.get("content-type")).toContain("text/markdown")
    expect(response.headers.get("content-disposition")).toMatch(/^attachment; filename=".*\.md"$/)
    expect(response.headers.get("cache-control")).toBe("no-store")

    const body = await response.text()
    expect(body).toContain("Sessions: 6")
    expect(body).toContain("Try again")
    expect(mocks.anchor).toHaveBeenCalledWith({
      businessId: "biz_1",
      actor: { userId: "member_1" },
      permission: "growth.read",
    })
  })

  it("clamps the window to the analytics range", async () => {
    await GET(request("?windowDays=999"), context())
    expect(mocks.analytics).toHaveBeenCalledWith("anchor_1", 90, expect.any(Number), {})
  })

  it("answers 404 for a business the caller cannot see", async () => {
    mocks.anchor.mockRejectedValue(new Error("NOT_FOUND"))

    const response = await GET(request(), context())
    expect(response.status).toBe(404)
  })
})
