import { beforeEach, describe, expect, it, vi } from "vitest"

const { requireUser, requireWorkspace, resolveBusinessAnchorProject, readAnalyticsConsent, setAnalyticsConsent } =
  vi.hoisted(() => ({
    requireUser: vi.fn(),
    requireWorkspace: vi.fn(),
    resolveBusinessAnchorProject: vi.fn(),
    readAnalyticsConsent: vi.fn(),
    setAnalyticsConsent: vi.fn(),
  }))

vi.mock("@/lib/auth/session", () => ({ requireUser }))
vi.mock("@/lib/business/http", () => ({
  requireWorkspace,
  actorOf: (user: { id: string }) => ({ kind: "user", id: user.id }),
}))
vi.mock("@/lib/connected-business/anchor", () => ({ resolveBusinessAnchorProject }))
vi.mock("@/lib/analytics/consent", () => ({ readAnalyticsConsent, setAnalyticsConsent }))
vi.mock("@/lib/analytics/feature-flags", () => ({ isAnalyticsInsightsEnabledForUser: () => true }))

const { GET, PATCH } = await import("./route")

function request(body?: unknown): Request {
  return new Request("http://localhost/api/businesses/b1/analytics-consent", {
    method: body === undefined ? "GET" : "PATCH",
    headers: { "content-type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  })
}

const params = { params: Promise.resolve({ businessId: "b1" }) }

beforeEach(() => {
  vi.clearAllMocks()
  requireUser.mockResolvedValue({ id: "member-1" })
  requireWorkspace.mockResolvedValue(undefined)
  resolveBusinessAnchorProject.mockResolvedValue({
    project: { id: "p1", userId: "owner-1" },
    ownerId: "owner-1",
  })
  readAnalyticsConsent.mockReturnValue({ enabled: false, updatedAt: 0 })
})

describe("business analytics consent route", () => {
  it("reports the stored flag for a member who may read growth data", async () => {
    readAnalyticsConsent.mockReturnValue({ enabled: true, updatedAt: 42 })
    const res = await GET(request(), params)
    expect(res.status).toBe(200)
    expect((await res.json()).data).toMatchObject({ enabled: true, updatedAt: 42, featureAvailable: true })
    expect(resolveBusinessAnchorProject).toHaveBeenCalledWith(
      expect.objectContaining({ businessId: "b1", permission: "growth.read" }),
    )
  })

  it("refuses a non-boolean before writing anything", async () => {
    const res = await PATCH(request({ enabled: "yes" }), params)
    expect(res.status).toBe(422)
    expect(setAnalyticsConsent).not.toHaveBeenCalled()
  })

  it("writes the flag against the owning account, not the acting member", async () => {
    setAnalyticsConsent.mockResolvedValue({ enabled: true, updatedAt: 99 })
    const res = await PATCH(request({ enabled: true }), params)
    expect(res.status).toBe(200)
    expect(setAnalyticsConsent).toHaveBeenCalledWith("p1", "owner-1", true)
    expect(resolveBusinessAnchorProject).toHaveBeenCalledWith(
      expect.objectContaining({ permission: "business.manage" }),
    )
    expect((await res.json()).data.message).toContain("can now read")
  })

  it("answers 409 when the anchor has no owning account", async () => {
    setAnalyticsConsent.mockResolvedValue(null)
    const res = await PATCH(request({ enabled: false }), params)
    expect(res.status).toBe(409)
  })
})
