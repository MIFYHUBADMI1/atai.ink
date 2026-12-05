import { renderToStaticMarkup } from "react-dom/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  businessPageContext: vi.fn(),
  listProjectDomains: vi.fn(),
  buildIntakeView: vi.fn(),
  businessSteps: vi.fn(),
  builderDashboard: vi.fn(),
  getProductComparison: vi.fn(),
  getLatestSeoAudit: vi.fn(),
  isSeoAuditEnabledForUser: vi.fn(),
  requireBusinessAccess: vi.fn(),
}))

vi.mock("@/lib/connected-business/page-context", () => ({ businessPageContext: mocks.businessPageContext }))
vi.mock("@/lib/domain/service", () => ({ listProjectDomains: mocks.listProjectDomains }))
vi.mock("@/lib/existing-business/view", () => ({ buildIntakeView: mocks.buildIntakeView }))
vi.mock("@/lib/existing-business/steps", () => ({ businessSteps: mocks.businessSteps }))
vi.mock("@/lib/connected-business/builders/service", () => ({ builderDashboard: mocks.builderDashboard }))
vi.mock("@/lib/analytics/product/service", () => ({ getProductComparison: mocks.getProductComparison }))
vi.mock("@/lib/marketing/seo/service", () => ({ getLatestSeoAudit: mocks.getLatestSeoAudit }))
vi.mock("@/lib/marketing/feature-flags", () => ({ isSeoAuditEnabledForUser: mocks.isSeoAuditEnabledForUser }))
vi.mock("@/lib/business/access", () => ({ requireBusinessAccess: mocks.requireBusinessAccess }))
vi.mock("@/components/connected-business/business-summary-header", () => ({
  BusinessSummaryHeader: () => <div data-testid="summary-header" />,
}))
vi.mock("@/components/existing-business/business-profile", () => ({
  BusinessProfile: () => <div data-testid="stepper" />,
}))

import { emptyProductSummary } from "@/lib/analytics/product/summary"

import BusinessOverviewPage from "./page"

const summary = { ...emptyProductSummary(30), sessions: 4, visitors: 3, pageViews: 10, totalEvents: 20 }

const comparison = {
  currentWindowDays: 30,
  previousWindowDays: 30,
  sessions: { current: 4, previous: 2, changePct: 100 },
  visitors: { current: 3, previous: 2, changePct: 50 },
  pageViews: { current: 10, previous: 5, changePct: 100 },
  conversions: { current: 0, previous: 0, changePct: null },
  conversionRate: { current: 0, previous: 0, changePct: null },
  revenueMinor: { current: 0, previous: 0, changePct: null },
  revenueComparable: false,
}

const builder = {
  connections: [
    {
      id: "bld_1",
      provider: "cursor",
      status: "connected",
      connectionType: "api_key",
      capabilities: [],
      autopilot: false,
      isDefault: true,
      hasCredential: true,
      connectedBy: "u1",
      connectedAt: 1,
    },
  ],
  priorities: [],
  prompt: null,
  tasks: [],
  githubConnected: false,
  costs: { promptCost: 10, taskCost: 25 },
  lovableOAuth: { callbackUrl: "", scopes: [] },
  providers: [],
}

const audit = {
  id: "seo_1",
  status: "completed",
  auditScore: { value: 72, version: "1.0", passedWeight: 7, failedWeight: 3, notApplicable: 0 },
  findings: [],
  score: { pass: 7, fail: 3, notObserved: 0 },
  pagesCrawled: 3,
}

const baseView = {
  startingPoint: "existing_business",
  objectives: [],
  overall: "completed",
  website: { submitted: true, analyzed: true, status: "completed", url: "https://study.atai.ink" },
  claim: { state: "yours" },
  domain: { verified: true, records: [], hostname: "study.atai.ink" },
  connection: { status: "verified", label: "Connected", firstSeenAt: 1, lastSeenAt: 2, guideIssuedAt: 3 },
  assessment: { status: "completed", generatedAt: 4, result: { priorities: [] } },
}

const project = {
  id: "anchor_1",
  intake: {
    website: {
      url: "https://study.atai.ink",
      reading: { capturedAt: 1, pages: [{ url: "https://study.atai.ink/", title: "Home" }] },
    },
  },
}

const render = async () =>
  renderToStaticMarkup(await BusinessOverviewPage({ params: Promise.resolve({ businessId: "biz_1" }) }))

describe("Business overview page", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.businessPageContext.mockResolvedValue({
      user: { id: "u1", featurePreferences: {} },
      business: { id: "biz_1", name: "Study", status: "active" },
      anchor: { projectId: "anchor_1" },
      project,
    })
    mocks.listProjectDomains.mockResolvedValue([])
    mocks.buildIntakeView.mockReturnValue(baseView)
    mocks.businessSteps.mockReturnValue({ steps: [{ done: true }, { done: true }, { done: true }], current: -1 })
    mocks.builderDashboard.mockResolvedValue(builder)
    mocks.getProductComparison.mockResolvedValue({ current: summary, previous: summary, comparison })
    mocks.getLatestSeoAudit.mockResolvedValue(audit)
    mocks.isSeoAuditEnabledForUser.mockReturnValue(true)
    mocks.requireBusinessAccess.mockResolvedValue({})
  })

  it("renders the four summary cards once setup is complete", async () => {
    const html = await render()

    expect(html).toContain('data-testid="summary-header"')
    expect(html).toContain("Analytics")
    expect(html).toContain("SEO &amp; conversion")
    expect(html).toContain("Coding agents")
    expect(html).toContain("Connection")
    expect(html).toContain("Onboard your application or business")

    expect(html).toContain('href="/business/biz_1/analytics"')
    expect(html).toContain('href="/business/biz_1/seo-conversion-audit"')
    expect(html).toContain('href="/business/biz_1/builder"')
    expect(html).toContain('href="/business/biz_1/connection"')
    expect(html).not.toContain('href="/project/')
    expect(html).not.toContain('data-testid="stepper"')
  })

  it("puts onboarding and coding agents first, then SEO, connection and analytics", async () => {
    const html = await render()

    // Onboarding and the coding agents share the first row; SEO and connection
    // keep their original two-column row; the measured analytics comes last.
    expect(html).toContain("grid items-start gap-4 lg:grid-cols-2")
    expect(html).toContain("grid gap-4 lg:grid-cols-2")

    const order = [
      ">Onboard your application or business</h2>",
      ">Coding agents</h2>",
      ">SEO &amp; conversion</h2>",
      ">Connection</h2>",
      ">Analytics</h2>",
    ]
    const indices = order.map((marker) => html.indexOf(marker))
    expect(indices.every((index) => index >= 0)).toBe(true)
    expect([...indices].sort((a, b) => a - b)).toEqual(indices)
  })

  it("keeps the setup stepper while setup is unfinished", async () => {
    mocks.businessSteps.mockReturnValue({ steps: [{ done: true }, { done: false }, { done: false }], current: 1 })

    const html = await render()

    expect(html).toContain('data-testid="stepper"')
    expect(html).not.toContain("SEO &amp; conversion")
    expect(html).not.toContain("Coding agents")
  })

  it("hides the analytics and SEO cards from a member without growth.read", async () => {
    mocks.requireBusinessAccess.mockImplementation(({ permission }: { permission: string }) =>
      permission === "growth.read" ? Promise.reject(new Error("forbidden")) : Promise.resolve({}),
    )

    const html = await render()

    expect(html).not.toContain("Open analytics")
    expect(html).not.toContain("SEO &amp; conversion")
    // The connection card is still readable with business.read alone, and the
    // builder card is gated by integrations.manage, not by growth.read.
    expect(html).toContain("Connection")
    expect(html).toContain("Coding agents")
  })

  it("hides the builder card from a member without integrations.manage", async () => {
    mocks.requireBusinessAccess.mockImplementation(({ permission }: { permission: string }) =>
      permission === "integrations.manage" ? Promise.reject(new Error("forbidden")) : Promise.resolve({}),
    )

    const html = await render()

    expect(html).not.toContain("Coding agents")
    expect(html).not.toContain("Locked until domain is proved")
    expect(html).toContain("Analytics")
    expect(html).toContain("SEO &amp; conversion")
  })

  it("locks the builder card until the domain is proved", async () => {
    mocks.buildIntakeView.mockReturnValue({
      ...baseView,
      domain: { verified: false, records: [], hostname: "study.atai.ink" },
      connection: { status: "pending", label: "Not connected yet" },
    })

    const html = await render()

    expect(html).toContain("Locked until domain is proved")
    expect(html).not.toContain("Coding agents")
  })
})
