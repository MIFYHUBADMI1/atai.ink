import { beforeEach, describe, expect, it, vi } from "vitest"

const { requireUser, requireWorkspace, getSettings, updateSettings, authorizeTeamCustomization } = vi.hoisted(() => ({
  requireUser: vi.fn(),
  requireWorkspace: vi.fn(),
  getSettings: vi.fn(),
  updateSettings: vi.fn(),
  authorizeTeamCustomization: vi.fn(),
}))

vi.mock("@/lib/auth/session", () => ({ requireUser }))
vi.mock("@/lib/business/http", () => ({
  requireWorkspace,
  actorOf: (user: { id: string }) => ({ kind: "user", id: user.id }),
}))
vi.mock("@/lib/business/team-settings-service", () => ({
  getBusinessTeamSettings: getSettings,
  updateBusinessTeamSettings: updateSettings,
}))
vi.mock("@/lib/billing/entitlements/require", () => ({
  authorizeTeamCustomization,
  entitlementDenial: (check: { allowed: boolean; message?: string } | null) =>
    check && !check.allowed ? check : null,
}))

const route = await import("./route")
const params = { params: Promise.resolve({ businessId: "biz_1" }) }
const settings = {
  seoSpecialist: {
    name: "Search Growth Desk",
    role: "Local search lead",
    tone: "coaching",
    instructions: "Prioritise local pages.",
  },
  analyticsTeam: {
    name: "Analytics Team",
    role: "Product analytics and retention lead",
    tone: "analytical",
    instructions: "",
  },
}

beforeEach(() => {
  vi.clearAllMocks()
  requireUser.mockResolvedValue({ id: "member" })
  requireWorkspace.mockResolvedValue({ enabled: true })
  getSettings.mockResolvedValue(settings)
  updateSettings.mockResolvedValue(settings)
  authorizeTeamCustomization.mockResolvedValue({ allowed: true })
})

describe("business teams route", () => {
  it("returns the teams and whether this account can edit them", async () => {
    const response = await route.GET(new Request("http://localhost"), params)
    expect(response.status).toBe(200)
    const body = await response.json()
    expect(body.data.settings.seoSpecialist.name).toBe("Search Growth Desk")
    expect(body.data.canCustomize).toBe(true)
    expect(getSettings).toHaveBeenCalledWith({
      businessId: "biz_1",
      actor: { kind: "user", id: "member" },
    })
  })

  it("reports a locked team without hiding the current settings", async () => {
    authorizeTeamCustomization.mockResolvedValue({
      allowed: false,
      code: "TEAM_CUSTOMIZATION_UNAVAILABLE",
      message: "Team customisation requires Scale or higher.",
    })
    const response = await route.GET(new Request("http://localhost"), params)
    expect(response.status).toBe(200)
    const body = await response.json()
    expect(body.data.canCustomize).toBe(false)
    expect(body.data.denial).toContain("Scale")
    expect(body.data.settings.seoSpecialist.name).toBe("Search Growth Desk")
  })

  it("saves one team through the service", async () => {
    const response = await route.PATCH(
      new Request("http://localhost", {
        method: "PATCH",
        body: JSON.stringify({ seoSpecialist: { name: "Search Growth Desk" } }),
      }),
      params,
    )
    expect(response.status).toBe(200)
    expect(updateSettings).toHaveBeenCalledWith({
      businessId: "biz_1",
      actor: { kind: "user", id: "member" },
      patch: { seoSpecialist: { name: "Search Growth Desk" } },
    })
  })

  it("refuses the write on a plan without team customisation", async () => {
    authorizeTeamCustomization.mockResolvedValue({
      allowed: false,
      code: "TEAM_CUSTOMIZATION_UNAVAILABLE",
      message: "Team customisation requires Scale or higher.",
    })
    const response = await route.PATCH(
      new Request("http://localhost", {
        method: "PATCH",
        body: JSON.stringify({ analyticsTeam: { name: "Data Desk" } }),
      }),
      params,
    )
    expect(response.status).toBe(402)
    expect(updateSettings).not.toHaveBeenCalled()
  })

  it("refuses an empty patch before the service runs", async () => {
    const response = await route.PATCH(
      new Request("http://localhost", { method: "PATCH", body: JSON.stringify({}) }),
      params,
    )
    expect(response.status).toBe(422)
    expect(updateSettings).not.toHaveBeenCalled()
  })
})
