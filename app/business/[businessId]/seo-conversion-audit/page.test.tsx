import { renderToStaticMarkup } from "react-dom/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("@/lib/billing/entitlements/require", () => ({
  authorizeSeo: vi.fn(async () => null),
  entitlementDenial: (check: unknown) => check ?? null,
}))
vi.mock("@/lib/business/access", () => ({
  requireBusinessAccess: vi.fn(async () => ({ role: "owner" })),
}))


const mocks = vi.hoisted(() => ({
  businessPageContext: vi.fn(),
  listProjectDomains: vi.fn(),
  verifiedHostnameForBusiness: vi.fn(),
  auditableSiteUrl: vi.fn(),
  isSeoAuditEnabledForUser: vi.fn(),
  getSeoJourneyAffordability: vi.fn(),
  getLatestSeoAudit: vi.fn(),
  getProductAnalyticsReport: vi.fn(),
  buildIntakeView: vi.fn(),
}))

vi.mock("@/lib/connected-business/page-context", () => ({ businessPageContext: mocks.businessPageContext }))
vi.mock("@/lib/domain/service", () => ({ listProjectDomains: mocks.listProjectDomains }))
vi.mock("@/lib/connected-business/anchor", () => ({ verifiedHostnameForBusiness: mocks.verifiedHostnameForBusiness }))
vi.mock("@/lib/connected-business/site-url", () => ({ auditableSiteUrl: mocks.auditableSiteUrl }))
vi.mock("@/lib/marketing/feature-flags", () => ({ isSeoAuditEnabledForUser: mocks.isSeoAuditEnabledForUser }))
vi.mock("@/lib/marketing/seo/journey-cost", () => ({ getSeoJourneyAffordability: mocks.getSeoJourneyAffordability }))
vi.mock("@/lib/marketing/seo/service", () => ({ getLatestSeoAudit: mocks.getLatestSeoAudit }))
vi.mock("@/lib/analytics/product/service", () => ({ getProductAnalyticsReport: mocks.getProductAnalyticsReport }))
vi.mock("@/lib/existing-business/view", () => ({ buildIntakeView: mocks.buildIntakeView }))
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), message: vi.fn() } }))
// The journey is a client component with router state; the page test is about
// the hero and the data it passes down.
vi.mock("@/components/connected-business/seo-journey", () => ({
  SeoConversionJourney: () => <div data-testid="journey" />,
}))

import { emptyProductSummary } from "@/lib/analytics/product/summary"
import { requireBusinessAccess } from "@/lib/business/access"

import BusinessSeoConversionAuditPage from "./page"

const assessment = {
  generatedAt: 4_000_000,
  understanding: "A small studio.",
  priorities: [],
  strengths: [],
  challenges: [],
  growthOpportunities: [],
  technicalOpportunities: [],
  marketingOpportunities: [],
  actionPlan: [],
  openQuestions: [],
  evidence: { websiteAnalysed: true, pagesCrawled: 1, ownerDescription: true, domainVerified: true },
}

const analysis = {
  headline: "The site is not SEO-ready yet",
  verdict: "One page crawled.",
  scoreExplanation: "Capped.",
  mostCriticalFinding: { title: "Only one public page", whyItMatters: "x", evidence: "1", action: "y", findingIds: [] },
  issues: [],
  risks: [],
  whereToWork: [],
  nextSteps: [],
}

const render = async () =>
  renderToStaticMarkup(await BusinessSeoConversionAuditPage({ params: Promise.resolve({ businessId: "biz_1" }) }))

describe("SEO & conversion audit page header", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.businessPageContext.mockResolvedValue({
      user: { id: "u1", featurePreferences: {} },
      actor: { kind: "user", id: "u1" },
      business: { id: "biz_1", name: "Study" },
      project: {
        id: "anchor_1",
        intake: {
          website: {
            url: "https://study.atai.ink",
            reading: { capturedAt: 3_000_000, pages: [{ url: "https://study.atai.ink/", title: "Home", headings: [], excerpt: "Home", chars: 100 }] },
          },
        },
      },
    })
    mocks.listProjectDomains.mockResolvedValue([])
    mocks.verifiedHostnameForBusiness.mockResolvedValue("study.atai.ink")
    mocks.auditableSiteUrl.mockResolvedValue("https://study.atai.ink")
    mocks.isSeoAuditEnabledForUser.mockReturnValue(true)
    mocks.getSeoJourneyAffordability.mockResolvedValue({
      required: 1560,
      available: 5000,
      steps: { readingCost: 40, assessmentCost: 60, engineCost: 0, crawlCost: 900, analysisCost: 600, total: 1560 },
    })
    mocks.getLatestSeoAudit.mockResolvedValue(null)
    mocks.getProductAnalyticsReport.mockResolvedValue({
      summary: { ...emptyProductSummary(30), sessions: 6 },
      pages: [],
      sampled: false,
      since: 0,
      until: 0,
      windowDays: 30,
    })
    mocks.buildIntakeView.mockReturnValue({ assessment: { result: assessment, attemptedAt: 4_000_000 } })
  })

  it("keeps only audit actions and the status strip", async () => {
    const html = await render()

    expect(html).toContain("study.atai.ink")
    expect(html).toContain("Domain proved")
    expect(html).toContain("1 page read")
    expect(html).toContain("Full process · 1560 credits")
    expect(html).toContain("Analytics reporting")

    // The one action reachable from the hero, and the journey below it.
    expect(html).toContain("Run the audit")
    expect(html).toContain('data-testid="journey"')
    // No rail duplicates, no dead anchor, no mislabeled settings link.
    expect(html).not.toContain("Run the crawl")
    expect(html).not.toContain("#seo-audit")
    expect(html).not.toContain('href="/business/biz_1/growth"')
    expect(html).not.toContain('href="/business/biz_1/analytics"')
    expect(html).not.toContain('href="/business/biz_1/settings"')
    expect(html).not.toContain('href="/business/biz_1/')
    expect(html).not.toContain("Download fix brief")
  })

  it("hides the audit trigger from a read-only member", async () => {
    vi.mocked(requireBusinessAccess).mockRejectedValueOnce(new Error("forbidden"))

    const html = await render()

    expect(html).not.toContain("Run the audit")
    expect(html).toContain("Ask SEO specialist")
    expect(html).toContain('data-testid="journey"')
  })

  it("reads as a workspace header, not a marketing hero", async () => {
    const html = await render()

    // The h1 is the site being audited, with one supporting line.
    expect(html).toContain("<h1")
    expect(html).toContain("study.atai.ink")
    expect(html).toContain("Evidence-backed diagnosis, search opportunities, and execution plan.")
    expect(html).not.toContain("Find what stops")
    expect(html).not.toContain("from-primary/10")
    // Metadata is quiet inline text, not bordered pills.
    expect(html).toContain("1 page read")
    expect(html).toContain("Analytics reporting")
    expect(html).toContain("Full process · 1560 credits")
    // The score is its own anchor and is named for assistive tech.
    expect(html).toContain("SEO health")
    expect(html).toContain("No score yet")
    expect(html).toContain('aria-label="SEO score not measured yet"')
  })

  it("re-labels the trigger and offers the brief once an analysis exists", async () => {
    mocks.getLatestSeoAudit.mockResolvedValue({
      id: "audit-1",
      url: "https://study.atai.ink/",
      status: "completed",
      score: { pass: 4, fail: 1, notObserved: 0 },
      auditScore: { value: 64 },
      pagesCrawled: 1,
      findings: [{ id: "title", label: "Title tag", status: "fail", observed: "Home" }],
      analysis,
      fromCache: false,
      createdAt: 5_000,
    })

    const html = await render()

    expect(html).toContain("Re-run the audit")
    expect(html).toContain("Download fix brief")
    expect(html).toContain("Copy SEO findings")
    expect(html).toContain("Ask SEO specialist")
    expect(html).toContain('aria-label="SEO score 64/100"')
    expect(html).toContain("64")
    expect(html).toContain("/ 100")
    // Secondary action first, primary action last, in one cluster.
    expect(html.indexOf("Download fix brief")).toBeLessThan(html.indexOf("Re-run the audit"))
    expect(html).toContain("Full process · 1560 credits")
  })

  it("runs the independent reads together", async () => {
    await render()
    for (const call of [
      mocks.listProjectDomains,
      mocks.verifiedHostnameForBusiness,
      mocks.auditableSiteUrl,
      mocks.getSeoJourneyAffordability,
      mocks.getLatestSeoAudit,
      mocks.getProductAnalyticsReport,
    ]) {
      expect(call).toHaveBeenCalledTimes(1)
    }
  })
})
