import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  requireUser: vi.fn(),
  authorizeBI: vi.fn(),
  authorizeMultiBusinessAnalytics: vi.fn(),
  listAnalyticsApplications: vi.fn(),
  getMultiBusinessComparison: vi.fn(),
}))

vi.mock("@/lib/auth/session", () => ({ requireUser: mocks.requireUser }))
vi.mock("@/lib/billing/entitlements/require", () => ({
  authorizeBI: mocks.authorizeBI,
  authorizeMultiBusinessAnalytics: mocks.authorizeMultiBusinessAnalytics,
  entitlementDenial: (check: { allowed?: boolean } | null) =>
    check && check.allowed === false ? check : null,
}))
vi.mock("@/lib/analytics/product/portfolio-applications", () => ({
  listAnalyticsApplications: mocks.listAnalyticsApplications,
}))
vi.mock("@/lib/analytics/product/service", () => ({
  getMultiBusinessComparison: mocks.getMultiBusinessComparison,
}))

import { emptyProductSummary } from "@/lib/analytics/product/summary"
import { buildMultiBusinessComparison } from "@/lib/analytics/product/multi-business"
import type { PortfolioApplication } from "@/lib/analytics/product/portfolio-types"
import { GET } from "./route"

const applications: PortfolioApplication[] = [
  {
    projectId: "p1",
    name: "Study",
    kind: "business",
    href: "/business/biz_1/analytics",
    keysHref: "/business/biz_1/onboarding",
  },
  {
    projectId: "p2",
    name: "Shop",
    kind: "project",
    href: "/project/p2/market",
    keysHref: "/project/p2/runtime/keys",
  },
  {
    projectId: "p3",
    name: "Not selected",
    kind: "project",
    href: "/project/p3/market",
    keysHref: "/project/p3/runtime/keys",
  },
]

const summary = {
  ...emptyProductSummary(30),
  sessions: 12,
  visitors: 9,
  pageViews: 30,
  totalEvents: 45,
  conversionRate: 0.5,
  uniqueConverters: 4,
}

const comparison = buildMultiBusinessComparison({
  projectIds: ["p1", "p2"],
  current: summary,
  previous: emptyProductSummary(30),
  currentByProject: new Map([
    ["p1", { ...summary, sessions: 8, visitors: 6 }],
    ["p2", { ...summary, sessions: 4, visitors: 3 }],
  ]),
  previousByProject: new Map(),
  sampled: false,
  since: 0,
  until: 1,
})

describe("GET /api/analytics/compare", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.requireUser.mockResolvedValue({ id: "u1" })
    mocks.authorizeBI.mockResolvedValue(null)
    mocks.authorizeMultiBusinessAnalytics.mockResolvedValue(null)
    mocks.listAnalyticsApplications.mockResolvedValue({
      applications,
      projectIds: applications.map((application) => application.projectId),
      total: applications.length,
      truncated: false,
    })
    mocks.getMultiBusinessComparison.mockResolvedValue(comparison)
  })

  it("returns the selected comparison and application metadata", async () => {
    const response = await GET(
      new Request("https://atai.ink/api/analytics/compare?projectIds=p1,p2&windowDays=7"),
    )
    const body = (await response.json()) as {
      data: { comparison: { rows: unknown[] }; applications: unknown[]; windowDays: number }
    }

    expect(response.status).toBe(200)
    expect(mocks.authorizeBI).toHaveBeenCalledWith("u1")
    expect(mocks.authorizeMultiBusinessAnalytics).toHaveBeenCalledWith("u1")
    expect(mocks.getMultiBusinessComparison).toHaveBeenCalledWith(["p1", "p2"], { windowDays: 7 })
    expect(body.data.comparison.rows).toHaveLength(2)
    expect(body.data.applications).toHaveLength(2)
    expect(body.data.windowDays).toBe(30)
  })

  it("accepts repeated projectIds parameters and drops duplicates", async () => {
    const response = await GET(
      new Request("https://atai.ink/api/analytics/compare?projectIds=p1&projectIds=p2&projectIds=p1"),
    )

    expect(response.status).toBe(200)
    expect(mocks.getMultiBusinessComparison).toHaveBeenCalledWith(["p1", "p2"], { windowDays: 30 })
  })

  it("refuses a portfolio that is not on a BI plan", async () => {
    mocks.authorizeBI.mockResolvedValue({
      allowed: false,
      code: "BI_UNAVAILABLE",
      reason: "Business intelligence requires Premium Starter or higher.",
    })

    const response = await GET(
      new Request("https://atai.ink/api/analytics/compare?projectIds=p1,p2"),
    )
    const body = (await response.json()) as { error: { code: string } }

    expect(response.status).toBe(402)
    expect(body.error.code).toBe("BI_UNAVAILABLE")
    expect(mocks.getMultiBusinessComparison).not.toHaveBeenCalled()
  })

  it("refuses a plan without multi-business analytics", async () => {
    mocks.authorizeMultiBusinessAnalytics.mockResolvedValue({
      allowed: false,
      code: "MULTI_BUSINESS_ANALYTICS_UNAVAILABLE",
      reason: "Multi-business analytics requires Scale or higher.",
    })

    const response = await GET(
      new Request("https://atai.ink/api/analytics/compare?projectIds=p1,p2"),
    )
    const body = (await response.json()) as { error: { code: string } }

    expect(response.status).toBe(402)
    expect(body.error.code).toBe("MULTI_BUSINESS_ANALYTICS_UNAVAILABLE")
    expect(mocks.getMultiBusinessComparison).not.toHaveBeenCalled()
  })

  it("requires at least two and at most six businesses", async () => {
    const small = await GET(new Request("https://atai.ink/api/analytics/compare?projectIds=p1"))
    expect(small.status).toBe(400)
    expect(((await small.json()) as { error: { code: string } }).error.code).toBe(
      "COMPARISON_SELECTION_TOO_SMALL",
    )

    const large = await GET(
      new Request(
        "https://atai.ink/api/analytics/compare?projectIds=p1,p2,p3,p4,p5,p6,p7",
      ),
    )
    expect(large.status).toBe(400)
    expect(((await large.json()) as { error: { code: string } }).error.code).toBe(
      "COMPARISON_SELECTION_TOO_LARGE",
    )
    expect(mocks.getMultiBusinessComparison).not.toHaveBeenCalled()
  })

  it("refuses a project outside the account's portfolio", async () => {
    const response = await GET(
      new Request("https://atai.ink/api/analytics/compare?projectIds=p1,someone-else"),
    )
    const body = (await response.json()) as { error: { code: string } }

    expect(response.status).toBe(404)
    expect(body.error.code).toBe("ANALYTICS_APPLICATION_NOT_FOUND")
    expect(mocks.getMultiBusinessComparison).not.toHaveBeenCalled()
  })

  it("exports exactly the compared businesses as CSV", async () => {
    const response = await GET(
      new Request("https://atai.ink/api/analytics/compare?projectIds=p1,p2&windowDays=30&format=csv"),
    )
    const csv = await response.text()

    expect(response.status).toBe(200)
    expect(response.headers.get("content-type")).toContain("text/csv")
    expect(response.headers.get("content-disposition")).toContain(
      "atai-multi-business-analytics-30d.csv",
    )
    expect(csv).toContain("Selected businesses,portfolio,,12")
    expect(csv).toContain("Study,business,p1,8")
    expect(csv).toContain("Shop,project,p2,4")
    expect(csv).not.toContain("Not selected")
  })
})
