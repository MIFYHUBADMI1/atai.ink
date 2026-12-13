import type { ReactNode } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  getCurrentUser: vi.fn(),
  userHasRealBusiness: vi.fn(),
  listAnalyticsApplications: vi.fn(),
  getPortfolioAnalyticsBundle: vi.fn(),
  getMultiBusinessComparison: vi.fn(),
}))

vi.mock("@/lib/auth/session", () => ({ getCurrentUser: mocks.getCurrentUser }))
vi.mock("@/lib/auth/page-guard", () => ({
  requireOnboardedPage: vi.fn(async () => mocks.getCurrentUser()),
  redirectIfPlanlessPage: vi.fn(),
}))
vi.mock("@/lib/dashboard/business-access", () => ({ userHasRealBusiness: mocks.userHasRealBusiness }))
vi.mock("@/lib/analytics/product/portfolio-applications", () => ({
  listAnalyticsApplications: mocks.listAnalyticsApplications,
}))
vi.mock("@/lib/analytics/product/service", () => ({
  getPortfolioAnalyticsBundle: mocks.getPortfolioAnalyticsBundle,
  getMultiBusinessComparison: mocks.getMultiBusinessComparison,
}))
vi.mock("@/components/dashboard/dashboard-shell", () => ({
  DashboardShell: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}))
vi.mock("@/components/analytics/portfolio-analytics-live", () => ({
  PortfolioAnalyticsLive: ({ applications }: { applications: unknown[] }) => (
    <div data-testid="portfolio-live">{applications.length} live</div>
  ),
}))

import { emptyProductSummary } from "@/lib/analytics/product/summary"

const entitlement = vi.hoisted(() => ({
  authorizeMultiBusinessAnalytics: vi.fn(async () => null),
  authorizeCustomerInsights: vi.fn(async () => null),
}))
vi.mock("@/lib/billing/entitlements/require", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/billing/entitlements/require")>()
  return {
    ...actual,
    authorizeBI: vi.fn(async () => null),
    authorizeMultiBusinessAnalytics: entitlement.authorizeMultiBusinessAnalytics,
    authorizeCustomerInsights: entitlement.authorizeCustomerInsights,
    entitlementDenial: (check: { allowed?: boolean } | null) =>
      check && check.allowed === false ? check : null,
  }
})

import AnalyticsPage from "./page"

const applications = {
  applications: [
    {
      projectId: "anchor_1",
      name: "Study",
      kind: "business" as const,
      href: "/business/biz_1/analytics",
      keysHref: "/business/biz_1/onboarding",
    },
    {
      projectId: "proj_1",
      name: "Built app",
      kind: "project" as const,
      href: "/project/proj_1/market",
      keysHref: "/project/proj_1/runtime/keys",
    },
  ],
  projectIds: ["anchor_1", "proj_1"],
  total: 2,
  truncated: false,
}

const summary = {
  ...emptyProductSummary(30),
  sessions: 10,
  visitors: 8,
  pageViews: 25,
  totalEvents: 40,
}

const bundle = {
  summary,
  previousSummary: emptyProductSummary(30),
  byProject: [],
  comparison: null,
  funnel: { steps: [], overallConversionRate: 0, scope: "session" as const, sampled: false },
  retention: { unit: "week" as const, periods: 6, cohorts: [], sampled: false },
  timeline: [],
  sampled: false,
  since: 0,
  until: 1,
  windowDays: 30,
  projectsWithData: 0,
}

const render = async (searchParams: Record<string, string> = {}) =>
  renderToStaticMarkup(await AnalyticsPage({ searchParams: Promise.resolve(searchParams) }))

describe("Analytics portfolio page", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.getCurrentUser.mockResolvedValue({ id: "u1", emailVerified: true })
    mocks.userHasRealBusiness.mockResolvedValue(true)
    mocks.listAnalyticsApplications.mockResolvedValue(applications)
    mocks.getPortfolioAnalyticsBundle.mockResolvedValue(bundle)
    mocks.getMultiBusinessComparison.mockResolvedValue(null)
    entitlement.authorizeMultiBusinessAnalytics.mockResolvedValue(null)
    entitlement.authorizeCustomerInsights.mockResolvedValue(null)
  })

  it("renders the portfolio header and passes the applications to the live view", async () => {
    mocks.getPortfolioAnalyticsBundle.mockResolvedValue({
      ...bundle,
      summary: { ...summary, windowDays: 7 },
      windowDays: 7,
    })

    const html = await render({ windowDays: "7" })

    expect(html).toContain(">Analytics</h1>")
    expect(html).toContain("2 applications")
    expect(html).toContain("Last 7 days")
    expect(html).toContain('href="/api/analytics/portfolio?format=csv&amp;windowDays=7"')
    expect(html).toContain("Customer insights")
    expect(html).toContain('data-testid="portfolio-live"')
    expect(mocks.getPortfolioAnalyticsBundle).toHaveBeenCalledWith(
      ["anchor_1", "proj_1"],
      expect.objectContaining({ windowDays: 7, compare: true }),
    )
    expect(mocks.getMultiBusinessComparison).toHaveBeenCalledWith(
      expect.arrayContaining(["anchor_1", "proj_1"]),
      { windowDays: 7 },
    )
  })

  it("does not read a comparison when the plan does not include it", async () => {
    entitlement.authorizeMultiBusinessAnalytics.mockResolvedValue({
      allowed: false,
      code: "MULTI_BUSINESS_ANALYTICS_UNAVAILABLE",
      reason: "Multi-business analytics requires Scale or higher.",
    })

    const html = await render()

    expect(html).toContain("Customer insights")
    expect(html).toContain('data-testid="portfolio-live"')
    expect(entitlement.authorizeMultiBusinessAnalytics).toHaveBeenCalledWith("u1")
    expect(mocks.getMultiBusinessComparison).not.toHaveBeenCalled()
  })

  it("explains the lock before it reads any analytics", async () => {
    mocks.userHasRealBusiness.mockResolvedValue(false)

    const html = await render()

    expect(html).toContain("Analytics unlocks when you have a business")
    expect(html).toContain("Build an application")
    expect(html).toContain("Connect a business")
    expect(mocks.listAnalyticsApplications).not.toHaveBeenCalled()
    expect(mocks.getPortfolioAnalyticsBundle).not.toHaveBeenCalled()
  })

  it("shows the empty state when the account has no applications", async () => {
    mocks.listAnalyticsApplications.mockResolvedValue({
      applications: [],
      projectIds: [],
      total: 0,
      truncated: false,
    })
    mocks.getPortfolioAnalyticsBundle.mockResolvedValue({
      ...bundle,
      summary: emptyProductSummary(30),
    })

    const html = await render()

    expect(html).toContain("No applications yet")
    expect(html).toContain("Start a business")
    expect(html).toContain("Connect a business")
    expect(html).not.toContain('data-testid="portfolio-live"')
  })

  it("explains when the application table is capped", async () => {
    mocks.listAnalyticsApplications.mockResolvedValue({
      ...applications,
      total: 60,
      truncated: true,
    })

    const html = await render()

    expect(html).toContain("Showing 2 of 60 applications")
    expect(html).toContain("Open All businesses")
  })
})
