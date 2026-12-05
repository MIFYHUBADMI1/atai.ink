import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("@/lib/billing/entitlements/require", () => ({
  authorizeBI: vi.fn(async () => null),
  entitlementDenial: (check: unknown) => check ?? null,
}))


const mocks = vi.hoisted(() => ({
  requireUser: vi.fn(),
  listAnalyticsApplications: vi.fn(),
  getPortfolioAnalyticsBundle: vi.fn(),
}))

vi.mock("@/lib/auth/session", () => ({ requireUser: mocks.requireUser }))
vi.mock("@/lib/analytics/product/portfolio-applications", () => ({
  listAnalyticsApplications: mocks.listAnalyticsApplications,
}))
vi.mock("@/lib/analytics/product/service", () => ({
  getPortfolioAnalyticsBundle: mocks.getPortfolioAnalyticsBundle,
}))

import { emptyProductSummary } from "@/lib/analytics/product/summary"
import { GET } from "./route"

const summary = {
  ...emptyProductSummary(30),
  sessions: 12,
  visitors: 9,
  pageViews: 30,
  totalEvents: 45,
  bounceRate: 0.25,
  conversionRate: 0.5,
  revenue: { totalMinor: 2500, currency: "USD", byCurrency: [{ currency: "USD", totalMinor: 2500, conversions: 2 }] },
}

const bundle = {
  summary,
  byProject: [
    {
      projectId: "p1",
      current: summary,
      previous: emptyProductSummary(30),
      comparison: null,
    },
  ],
  comparison: null,
  funnel: { steps: [], overallConversionRate: 0, scope: "session" as const, sampled: false },
  retention: { unit: "week" as const, periods: 6, cohorts: [], sampled: false },
  timeline: [],
  sampled: false,
  since: 0,
  until: 1,
  windowDays: 30,
  projectsWithData: 1,
}

const applications = {
  applications: [
    {
      projectId: "p1",
      name: "Study",
      kind: "business" as const,
      href: "/business/biz_1/analytics",
      keysHref: "/business/biz_1/onboarding",
    },
  ],
  projectIds: ["p1"],
  total: 1,
  truncated: false,
}

describe("GET /api/analytics/portfolio", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.requireUser.mockResolvedValue({ id: "u1" })
    mocks.listAnalyticsApplications.mockResolvedValue(applications)
    mocks.getPortfolioAnalyticsBundle.mockResolvedValue(bundle)
  })

  it("returns the aggregate, per-application rows and report sections", async () => {
    const response = await GET(
      new Request(
        "https://atai.ink/api/analytics/portfolio?windowDays=7&compare=1&funnel=page%3A%2F%2Cevent%3Asignup&retention=day%3A3&timeline=8&scope=visitor",
      ),
    )
    const body = (await response.json()) as { data: Record<string, unknown> }

    expect(response.status).toBe(200)
    expect(body.data.summary).toMatchObject({ sessions: 12 })
    expect(body.data.byProject).toHaveLength(1)
    expect(body.data.applications).toHaveLength(1)
    expect(mocks.getPortfolioAnalyticsBundle).toHaveBeenCalledWith(["p1"], {
      windowDays: 7,
      compare: true,
      funnelSteps: [
        { type: "page", value: "/" },
        { type: "event", value: "signup" },
      ],
      retention: { unit: "day", periods: 3 },
      timelineLimit: 8,
      scope: "visitor",
    })
  })

  it("defaults the live read to the session scope and no comparison", async () => {
    const response = await GET(new Request("https://atai.ink/api/analytics/portfolio"))

    expect(response.status).toBe(200)
    expect(mocks.getPortfolioAnalyticsBundle).toHaveBeenCalledWith(["p1"], {
      windowDays: 30,
      compare: false,
      funnelSteps: undefined,
      retention: { unit: "week", periods: 6 },
      timelineLimit: 12,
      scope: "session",
    })
  })

  it("exports the same rows as CSV with the aggregate first", async () => {
    const response = await GET(new Request("https://atai.ink/api/analytics/portfolio?format=csv&windowDays=30"))

    expect(response.status).toBe(200)
    expect(response.headers.get("content-type")).toContain("text/csv")
    expect(response.headers.get("content-disposition")).toContain("atai-portfolio-analytics-30d.csv")
    const csv = await response.text()
    expect(csv.split("\n")[0]).toContain("application,type,project_id")
    expect(csv).toContain("All applications,portfolio,,12,9,30,45")
    expect(csv).toContain("Study,business,p1,12")
  })

  it("answers an empty portfolio with an empty summary rather than an error", async () => {
    mocks.listAnalyticsApplications.mockResolvedValue({
      applications: [],
      projectIds: [],
      total: 0,
      truncated: false,
    })
    mocks.getPortfolioAnalyticsBundle.mockResolvedValue({
      ...bundle,
      summary: emptyProductSummary(30),
      byProject: [],
      projectsWithData: 0,
    })

    const response = await GET(new Request("https://atai.ink/api/analytics/portfolio"))
    const body = (await response.json()) as { data: Record<string, unknown> }

    expect(response.status).toBe(200)
    expect(body.data.summary).toMatchObject({ sessions: 0 })
    expect(body.data.applications).toEqual([])
  })
})
