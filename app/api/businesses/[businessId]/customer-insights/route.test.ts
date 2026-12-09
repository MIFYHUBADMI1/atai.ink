import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  requireUser: vi.fn(),
  requireWorkspace: vi.fn(),
  actorOf: vi.fn(),
  resolveBusinessAnchorProject: vi.fn(),
  authorizeBI: vi.fn(),
  authorizeCustomerInsights: vi.fn(),
  entitlementDenial: vi.fn(),
  customerInsightsResponse: vi.fn(),
}))

vi.mock("@/lib/auth/session", () => ({ requireUser: mocks.requireUser }))
vi.mock("@/lib/business/http", () => ({
  requireWorkspace: mocks.requireWorkspace,
  actorOf: mocks.actorOf,
}))
vi.mock("@/lib/connected-business/anchor", () => ({
  resolveBusinessAnchorProject: mocks.resolveBusinessAnchorProject,
}))
vi.mock("@/lib/billing/entitlements/require", () => ({
  authorizeBI: mocks.authorizeBI,
  authorizeCustomerInsights: mocks.authorizeCustomerInsights,
  entitlementDenial: mocks.entitlementDenial,
}))
vi.mock("@/lib/analytics/product/customer-insights-http", () => ({
  customerInsightsResponse: mocks.customerInsightsResponse,
}))

import { GET } from "./route"

describe("GET /api/businesses/[businessId]/customer-insights", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.requireUser.mockResolvedValue({ id: "u1" })
    mocks.requireWorkspace.mockResolvedValue(undefined)
    mocks.actorOf.mockReturnValue({ id: "u1" })
    mocks.resolveBusinessAnchorProject.mockResolvedValue({ project: { id: "anchor" }, ownerId: "owner" })
    mocks.authorizeBI.mockResolvedValue({ allowed: true })
    mocks.authorizeCustomerInsights.mockResolvedValue({ allowed: true })
    mocks.entitlementDenial.mockImplementation((check: { allowed: boolean; code?: string; message?: string } | null) =>
      check && !check.allowed ? check : null,
    )
    mocks.customerInsightsResponse.mockResolvedValue(new Response("ok"))
  })

  it("reads through the anchor project without exposing its id", async () => {
    const response = await GET(
      new Request("http://localhost/api/businesses/b1/customer-insights?window=7"),
      { params: Promise.resolve({ businessId: "b1" }) },
    )

    expect(response.status).toBe(200)
    expect(mocks.requireWorkspace).toHaveBeenCalledWith("u1", "read")
    expect(mocks.resolveBusinessAnchorProject).toHaveBeenCalledWith({
      businessId: "b1",
      actor: { id: "u1" },
      permission: "growth.read",
    })
    expect(mocks.customerInsightsResponse).toHaveBeenCalledWith(["anchor"], expect.any(Request))
  })

  it("returns 404 for a business the caller cannot reach", async () => {
    mocks.resolveBusinessAnchorProject.mockRejectedValue(new Error("BUSINESS_NOT_FOUND"))

    const response = await GET(
      new Request("http://localhost/api/businesses/b1/customer-insights"),
      { params: Promise.resolve({ businessId: "b1" }) },
    )

    expect(response.status).toBe(404)
    expect(mocks.customerInsightsResponse).not.toHaveBeenCalled()
  })

  it("refuses when the business owner's plan does not include customer insights", async () => {
    mocks.authorizeCustomerInsights.mockResolvedValue({
      allowed: false,
      code: "CUSTOMER_INSIGHTS_UNAVAILABLE",
      message: "Customer insights requires Scale or higher.",
    })

    const response = await GET(
      new Request("http://localhost/api/businesses/b1/customer-insights"),
      { params: Promise.resolve({ businessId: "b1" }) },
    )

    expect(response.status).toBe(402)
    expect(mocks.customerInsightsResponse).not.toHaveBeenCalled()
  })
})
