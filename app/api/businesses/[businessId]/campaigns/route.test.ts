import { beforeEach, describe, expect, it, vi } from "vitest"

/**
 * The campaign routes, addressed by business.
 *
 * These pin the two halves that matter: membership decides access, and the
 * store receives the anchor project's *owner* — a member acting on the
 * business must not create a campaign the owner cannot see.
 */

const { requireUser, requireWorkspace, resolveBusinessAnchorProject, createCampaign, listCampaigns, updateCampaignStatus } =
  vi.hoisted(() => ({
    requireUser: vi.fn(),
    requireWorkspace: vi.fn(),
    resolveBusinessAnchorProject: vi.fn(),
    createCampaign: vi.fn(),
    listCampaigns: vi.fn(),
    updateCampaignStatus: vi.fn(),
  }))

vi.mock("@/lib/auth/session", () => ({ requireUser }))
vi.mock("@/lib/business/http", () => ({
  requireWorkspace,
  actorOf: (user: { id: string }) => ({ kind: "user", id: user.id }),
}))
vi.mock("@/lib/connected-business/anchor", () => ({ resolveBusinessAnchorProject }))
vi.mock("@/lib/marketing/campaigns/service", () => ({
  createCampaign,
  listCampaigns,
  updateCampaignStatus,
}))

const { AppError } = await import("@/lib/errors")
const list = await import("./route")
const one = await import("./[campaignId]/route")

const params = <T extends Record<string, string>>(value: T) => ({ params: Promise.resolve(value) })
const request = (method: string, body?: unknown) =>
  new Request("http://localhost/api", {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  })

const campaign = {
  _id: "oid",
  id: "campaign_1",
  userId: "owner",
  projectId: "p1",
  name: "Spring menu launch",
  objective: "Bring back last spring's customers.",
  channels: ["email"],
  status: "draft",
  plannedBudgetCents: 25000,
  utmCampaign: "spring-menu-launch",
  startDate: null,
  endDate: null,
  origin: "user_created",
  createdAt: 1,
  updatedAt: 1,
  pausedAt: null,
  cancelledAt: null,
}

beforeEach(() => {
  vi.clearAllMocks()
  requireUser.mockResolvedValue({ id: "member" })
  requireWorkspace.mockResolvedValue({ enabled: true })
  resolveBusinessAnchorProject.mockResolvedValue({ project: { id: "p1", userId: "owner" }, ownerId: "owner" })
  createCampaign.mockResolvedValue(campaign)
  listCampaigns.mockResolvedValue([campaign])
  updateCampaignStatus.mockResolvedValue({ ...campaign, status: "active" })
})

describe("GET /api/businesses/[businessId]/campaigns", () => {
  it("returns the campaigns with the project's own records", async () => {
    const response = await list.GET(request("GET"), params({ businessId: "biz_1" }))
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.data.campaigns).toHaveLength(1)
    expect(body.data.campaigns[0]).toMatchObject({ id: "campaign_1", status: "draft" })
    expect(body.data.campaigns[0]).not.toHaveProperty("userId")
    expect(body.data.campaigns[0]).not.toHaveProperty("projectId")
    expect(resolveBusinessAnchorProject).toHaveBeenCalledWith(
      expect.objectContaining({ permission: "growth.read" }),
    )
  })

  it("answers 404 for an unknown business or a non-member", async () => {
    resolveBusinessAnchorProject.mockRejectedValue(new AppError("BUSINESS_NOT_FOUND", "Not found.", 404))

    const response = await list.GET(request("GET"), params({ businessId: "biz_1" }))

    expect(response.status).toBe(404)
    expect(listCampaigns).not.toHaveBeenCalled()
  })
})

describe("POST /api/businesses/[businessId]/campaigns", () => {
  it("refuses a campaign with no name", async () => {
    const response = await list.POST(request("POST", { objective: "Grow" }), params({ businessId: "biz_1" }))

    expect(response.status).toBe(422)
    expect(createCampaign).not.toHaveBeenCalled()
  })

  it("creates the campaign for the owner, not the acting member", async () => {
    const response = await list.POST(
      request("POST", { name: "Spring menu launch", channels: ["email"], plannedBudgetCents: 25000 }),
      params({ businessId: "biz_1" }),
    )
    const body = await response.json()

    expect(response.status).toBe(201)
    expect(body.data.campaign.id).toBe("campaign_1")
    expect(createCampaign).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: "owner",
        projectId: "p1",
        name: "Spring menu launch",
        channels: ["email"],
        plannedBudgetCents: 25000,
        origin: "user_created",
      }),
    )
    expect(resolveBusinessAnchorProject).toHaveBeenCalledWith(
      expect.objectContaining({ permission: "growth.publish" }),
    )
  })

  it("strips fields the founder cannot set", async () => {
    await list.POST(
      request("POST", { name: "Spring menu launch", status: "active", userId: "someone-else" }),
      params({ businessId: "biz_1" }),
    )

    const payload = createCampaign.mock.calls[0][0]
    expect(payload).not.toHaveProperty("status")
    expect(payload.userId).toBe("owner")
  })
})

describe("PATCH /api/businesses/[businessId]/campaigns/[campaignId]", () => {
  it("launches the campaign", async () => {
    const response = await one.PATCH(
      request("PATCH", { status: "active" }),
      params({ businessId: "biz_1", campaignId: "campaign_1" }),
    )
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.data.campaign.status).toBe("active")
    expect(updateCampaignStatus).toHaveBeenCalledWith({
      userId: "owner",
      projectId: "p1",
      campaignId: "campaign_1",
      status: "active",
    })
  })

  it("refuses an unknown status", async () => {
    const response = await one.PATCH(
      request("PATCH", { status: "sold" }),
      params({ businessId: "biz_1", campaignId: "campaign_1" }),
    )

    expect(response.status).toBe(422)
    expect(updateCampaignStatus).not.toHaveBeenCalled()
  })
})
