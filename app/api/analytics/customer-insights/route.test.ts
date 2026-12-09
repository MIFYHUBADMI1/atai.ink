import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  requireUser: vi.fn(),
  authorizeBI: vi.fn(),
  authorizeCustomerInsights: vi.fn(),
  entitlementDenial: vi.fn(),
  listAnalyticsApplications: vi.fn(),
  customerInsightsResponse: vi.fn(),
}))

vi.mock("@/lib/auth/session", () => ({ requireUser: mocks.requireUser }))
vi.mock("@/lib/billing/entitlements/require", () => ({
  authorizeBI: mocks.authorizeBI,
  authorizeCustomerInsights: mocks.authorizeCustomerInsights,
  entitlementDenial: mocks.entitlementDenial,
}))
vi.mock("@/lib/analytics/product/portfolio-applications", () => ({
  listAnalyticsApplications: mocks.listAnalyticsApplications,
}))
vi.mock("@/lib/analytics/product/customer-insights-http", () => ({
  customerInsightsResponse: mocks.customerInsightsResponse,
}))

import { GET } from "./route"

describe("GET /api/analytics/customer-insights", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.requireUser.mockResolvedValue({ id: "u1" })
    mocks.authorizeBI.mockResolvedValue({ allowed: true })
    mocks.authorizeCustomerInsights.mockResolvedValue({ allowed: true })
    mocks.entitlementDenial.mockImplementation((check: { allowed: boolean; code?: string; message?: string } | null) =>
      check && !check.allowed ? check : null,
    )
    mocks.listAnalyticsApplications.mockResolvedValue({
      applications: [],
      projectIds: ["p1", "p2"],
      total: 2,
      truncated: false,
    })
    mocks.customerInsightsResponse.mockResolvedValue(new Response("ok"))
  })

  it("defaults to every application the account can see", async () => {
    const response = await GET(new Request("http://localhost/api/analytics/customer-insights?window=30"))

    expect(response.status).toBe(200)
    expect(mocks.customerInsightsResponse).toHaveBeenCalledWith(["p1", "p2"], expect.any(Request))
  })

  it("narrows to the requested applications without widening the set", async () => {
    await GET(
      new Request("http://localhost/api/analytics/customer-insights?projectIds=p1,p2&window=90"),
    )

    expect(mocks.customerInsightsResponse).toHaveBeenCalledWith(["p1", "p2"], expect.any(Request))
  })

  it("refuses a project id from another account", async () => {
    const response = await GET(
      new Request("http://localhost/api/analytics/customer-insights?projectIds=p1,other"),
    )

    expect(response.status).toBe(404)
    expect(mocks.customerInsightsResponse).not.toHaveBeenCalled()
  })

  it("refuses before reading events when BI is not on the plan", async () => {
    mocks.authorizeBI.mockResolvedValue({ allowed: false, code: "PLAN_LIMIT", message: "Upgrade for analytics." })

    const response = await GET(new Request("http://localhost/api/analytics/customer-insights"))

    expect(response.status).toBe(402)
    expect(mocks.listAnalyticsApplications).not.toHaveBeenCalled()
    expect(mocks.customerInsightsResponse).not.toHaveBeenCalled()
  })

  it("refuses when customer insights are not on the plan", async () => {
    mocks.authorizeCustomerInsights.mockResolvedValue({
      allowed: false,
      code: "CUSTOMER_INSIGHTS_UNAVAILABLE",
      message: "Customer insights requires Scale or higher.",
    })

    const response = await GET(new Request("http://localhost/api/analytics/customer-insights"))

    expect(response.status).toBe(402)
    expect(mocks.listAnalyticsApplications).not.toHaveBeenCalled()
  })
})
