import { beforeEach, describe, expect, it, vi } from "vitest"

const { requireUser, requireWorkspace, requireBusinessAccess, readPreferences, updatePreferences } = vi.hoisted(
  () => ({
    requireUser: vi.fn(),
    requireWorkspace: vi.fn(),
    requireBusinessAccess: vi.fn(),
    readPreferences: vi.fn(),
    updatePreferences: vi.fn(),
  }),
)

vi.mock("@/lib/auth/session", () => ({ requireUser }))
vi.mock("@/lib/business/http", () => ({
  requireWorkspace,
  actorOf: (user: { id: string }) => ({ kind: "user", id: user.id }),
}))
vi.mock("@/lib/business/access", () => ({ requireBusinessAccess }))
vi.mock("@/lib/business/notifications", () => ({ updateBusinessNotificationPreferences: updatePreferences }))
vi.mock("@/lib/notifications/business-preferences", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/notifications/business-preferences")>()
  return { ...actual, readBusinessNotificationPreferences: readPreferences }
})

const route = await import("./route")
const params = { params: Promise.resolve({ businessId: "biz_1" }) }
const defaults = {
  weeklySummary: true,
  lowCredits: true,
  connectionFailures: true,
  security: true,
}

beforeEach(() => {
  vi.clearAllMocks()
  requireUser.mockResolvedValue({ id: "member" })
  requireWorkspace.mockResolvedValue({ enabled: true })
  requireBusinessAccess.mockResolvedValue({ role: "owner", business: { id: "biz_1" } })
  readPreferences.mockResolvedValue(defaults)
  updatePreferences.mockResolvedValue({ id: "bnp_1", businessId: "biz_1", ...defaults })
})

describe("business notification route", () => {
  it("returns the stored preferences for a member", async () => {
    const response = await route.GET(new Request("http://localhost"), params)
    expect(response.status).toBe(200)
    expect((await response.json()).data.preferences).toEqual(defaults)
    expect(requireBusinessAccess).toHaveBeenCalledWith(
      expect.objectContaining({ businessId: "biz_1", permission: "business.read" }),
    )
  })

  it("saves only the switch that changed", async () => {
    const response = await route.PATCH(
      new Request("http://localhost", { method: "PATCH", body: JSON.stringify({ lowCredits: false }) }),
      params,
    )
    expect(response.status).toBe(200)
    expect(updatePreferences).toHaveBeenCalledWith({
      businessId: "biz_1",
      actor: { kind: "user", id: "member" },
      patch: { lowCredits: false },
    })
  })

  it("refuses an empty patch before the service runs", async () => {
    const response = await route.PATCH(
      new Request("http://localhost", { method: "PATCH", body: JSON.stringify({}) }),
      params,
    )
    expect(response.status).toBe(422)
    expect(updatePreferences).not.toHaveBeenCalled()
  })
})
