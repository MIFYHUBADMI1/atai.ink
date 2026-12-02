import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}))
vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn(), message: vi.fn() },
}))

import { OpportunityCard, SeoConversionJourney } from "./seo-journey"
import { buildSeoJourney } from "@/lib/connected-business/seo-journey"
import { emptyProductSummary } from "@/lib/analytics/product/summary"
import type { BusinessAssessment, IntakeWebsiteReading } from "@/lib/types/business-intake"
import type { SeoAnalysisReport } from "@/lib/types/db"
import type { SeoOpportunity } from "@/lib/connected-business/seo-journey"

const reading: IntakeWebsiteReading = {
  capturedAt: 2_000_000,
  digest: "Home",
  finalUrl: "https://example.com/",
  pagesRead: 1,
  charsRead: 200,
  pages: [{ url: "https://example.com/", title: "Home", headings: ["A calmer way to work"], excerpt: "Home", chars: 200 }],
}

const assessment: BusinessAssessment = {
  generatedAt: 3_000_000,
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

const analysis: SeoAnalysisReport = {
  headline: "The site is not SEO-ready yet",
  verdict: "The crawl found a missing page title and could not verify every required signal.",
  scoreExplanation: "Only one page was crawled, so the score is capped.",
  mostCriticalFinding: {
    title: "Only one public page",
    whyItMatters: "A one-page site cannot demonstrate a content architecture.",
    evidence: "1 page crawled.",
    action: "Publish at least five useful pages.",
    findingIds: ["site_breadth"],
  },
  issues: [
    {
      title: "Too few public pages",
      severity: "critical",
      evidence: "1 page crawled.",
      whyItMatters: "Search engines have almost nothing to rank.",
      action: "Publish the pages that answer customer questions.",
      findingIds: ["site_breadth"],
    },
  ],
  risks: ["The site remains hard to discover."],
  whereToWork: [
    { area: "Site breadth", why: "There is almost no content.", action: "Add five useful pages.", findingIds: ["site_breadth"] },
  ],
  nextSteps: ["Publish the missing pages.", "Re-run the audit."],
}

describe("SeoConversionJourney", () => {
  it("starts with Stage 01 and does not render the later stages below it", () => {
    const analytics = emptyProductSummary(30)
    const journey = buildSeoJourney({
      businessId: "biz_1",
      hostname: "example.com",
      verified: true,
      reading,
      assessment,
      auditStatus: null,
      report: null,
      analytics,
      auditEnabled: true,
      auditReady: true,
    })
    const html = renderToStaticMarkup(
      <SeoConversionJourney
        businessId="biz_1"
        journey={journey}
        reading={reading}
        assessment={assessment}
        auditPanel={{
          enabled: true,
          ready: true,
          notReadyMessage: "",
          cost: 10,
          available: 100,
          latest: null,
        }}
      />,
    )
    expect(html).toContain("Stage 01")
    expect(html).toContain("Fresh evidence, collected in order")
    expect(html).toContain("Run deep audit")
    expect(html).toContain("Refresh evidence")
    expect(html).toContain("Reading + audit · example.com")
    expect(html).toContain("Continue to Understand the Business")
    expect(html).not.toContain("Reading results")
    expect(html).not.toContain("Deep SEO audit results")
    expect(html).not.toContain("No audit yet")
    expect(html).not.toContain("Read again")
    expect(html).not.toContain("Now that the evidence is in")
    expect(html).not.toContain("Suggestion files")
  })

  it("opens Understand on the strict analysis when one exists", () => {
    const analytics = emptyProductSummary(30)
    const journey = buildSeoJourney({
      businessId: "biz_1",
      hostname: "example.com",
      verified: true,
      reading,
      assessment,
      auditStatus: "completed",
      report: null,
      analysis,
      analytics,
      auditEnabled: true,
      auditReady: true,
    })
    const html = renderToStaticMarkup(
      <SeoConversionJourney
        businessId="biz_1"
        journey={journey}
        reading={reading}
        assessment={assessment}
        auditPanel={{
          enabled: true,
          ready: true,
          notReadyMessage: "",
          cost: 10,
          available: 100,
          latest: {
            id: "audit-1",
            url: "https://example.com/",
            status: "completed",
            score: { pass: 4, fail: 1, notObserved: 0 },
            pagesCrawled: 1,
            findings: [{ id: "title", label: "Title tag", status: "fail", observed: "Home" }],
            fromCache: false,
            createdAt: 5_000,
          },
        }}
      />,
    )

    expect(html).toContain("The strict AI report")
    expect(html).toContain("Strict SEO assessment")
    expect(html).toContain("Most critical finding")
    expect(html).toContain("Issues found")
    expect(html).toContain("What to do next")
    expect(html).toContain("Download fix brief")
    expect(html).toContain("Diagnosis")
    expect(html).toContain("Opportunities")
    expect(html).toContain("Suggestions")
    expect(html).not.toContain("Stage 03")
    expect(html).not.toContain("Previous understanding")
    expect(html).not.toContain("Confirmed by current evidence")
    expect(html).not.toContain(assessment.understanding)
    expect(html).not.toContain("Reading results")
    expect(html).not.toContain("No audit yet")
  })

  it("renders one five-step bar with the active step, counts and a matching heading", () => {
    const journey = buildSeoJourney({
      businessId: "biz_1",
      hostname: "example.com",
      verified: true,
      reading,
      assessment,
      auditStatus: "completed",
      report: null,
      analysis,
      analytics: emptyProductSummary(30),
      auditEnabled: true,
      auditReady: true,
    })
    const html = renderToStaticMarkup(
      <SeoConversionJourney
        businessId="biz_1"
        journey={journey}
        reading={reading}
        assessment={assessment}
        auditPanel={{
          enabled: true,
          ready: true,
          notReadyMessage: "",
          cost: 10,
          available: 100,
          latest: null,
        }}
      />,
    )

    // One bar, five steps, in order.
    expect(html).toContain("SEO and conversion journey")
    const labels = ["Discover", "AI Report", "Diagnosis", "Opportunities", "Suggestions"]
    for (const label of labels) expect(html).toContain(label)
    expect(labels.map((label) => html.indexOf(label))).toEqual(
      [...labels.map((label) => html.indexOf(label))].sort((a, b) => a - b),
    )
    // The active step is announced and the heading names the same step.
    expect(html).toContain('aria-current="step"')
    expect(html).toContain("Stage 02 · AI Report")
    expect(html).not.toContain("Stage 02 · Understand the Business")
    // The AI Report step carries the finding count from the analysis.
    expect(html).toContain(">1</span>")
  })

  it("keeps the earlier steps open so a founder can go back", () => {
    const journey = buildSeoJourney({
      businessId: "biz_1",
      hostname: "example.com",
      verified: true,
      reading,
      assessment,
      auditStatus: "completed",
      report: null,
      analysis,
      analytics: emptyProductSummary(30),
      auditEnabled: true,
      auditReady: true,
    })
    const html = renderToStaticMarkup(
      <SeoConversionJourney
        businessId="biz_1"
        journey={journey}
        reading={reading}
        assessment={assessment}
        auditPanel={{ enabled: true, ready: true, notReadyMessage: "", cost: 10, available: 100, latest: null }}
      />,
    )

    const steps = html.split("<button").slice(1)
    const stepButton = (hint: string) => steps.find((step) => step.includes(hint))

    // The earlier step is reachable, so the founder can go back.
    const discover = stepButton("Evidence &amp; crawl")
    expect(discover).toBeDefined()
    expect(discover).not.toContain("disabled")

    // A later step with no evidence behind it stays closed.
    const opportunities = stepButton("Supported by evidence")
    expect(opportunities).toContain("disabled")
  })

  it("shows the raw AI reply when it could not be parsed into the strict report", () => {
    const analytics = emptyProductSummary(30)
    const raw = "The homepage has no title. Add a clear title and a meta description before re-running the crawl."
    const journey = buildSeoJourney({
      businessId: "biz_1",
      hostname: "example.com",
      verified: true,
      reading,
      assessment,
      auditStatus: "completed",
      report: null,
      analysisRaw: raw,
      analysisParseIssue: "The AI reply could not be parsed into the strict report schema.",
      analysisModel: "openrouter/auto",
      analytics,
      auditEnabled: true,
      auditReady: true,
    })
    const html = renderToStaticMarkup(
      <SeoConversionJourney
        businessId="biz_1"
        journey={journey}
        reading={reading}
        assessment={assessment}
        auditPanel={{
          enabled: true,
          ready: true,
          notReadyMessage: "",
          cost: 10,
          available: 100,
          latest: {
            id: "audit-1",
            url: "https://example.com/",
            status: "completed",
            score: { pass: 4, fail: 1, notObserved: 0 },
            pagesCrawled: 1,
            findings: [{ id: "title", label: "Title tag", status: "fail", observed: "Home" }],
            analysisRaw: raw,
            analysisParseIssue: "The AI reply could not be parsed into the strict report schema.",
            fromCache: false,
            createdAt: 5_000,
          },
        }}
      />,
    )

    expect(html).toContain("Raw AI reply")
    expect(html).toContain("shown exactly as")
    expect(html).toContain("The homepage has no title.")
    expect(html).not.toContain("The AI report is not ready yet")
  })

  it("offers a report-only retry when the crawl completed without an AI report", () => {
    const analytics = emptyProductSummary(30)
    const journey = buildSeoJourney({
      businessId: "biz_1",
      hostname: "example.com",
      verified: true,
      reading,
      assessment,
      auditStatus: "completed",
      report: null,
      analytics,
      auditEnabled: true,
      auditReady: true,
    })
    const html = renderToStaticMarkup(
      <SeoConversionJourney
        businessId="biz_1"
        journey={journey}
        reading={reading}
        assessment={assessment}
        auditPanel={{
          enabled: true,
          ready: true,
          notReadyMessage: "",
          cost: 10,
          available: 100,
          costBreakdown: {
            readingCost: 2,
            assessmentCost: 3,
            engineCost: 0,
            crawlCost: 3,
            analysisCost: 2,
            total: 10,
          },
          latest: {
            id: "audit-1",
            url: "https://example.com/",
            status: "completed",
            score: { pass: 4, fail: 1, notObserved: 0 },
            pagesCrawled: 1,
            findings: [{ id: "title", label: "Title tag", status: "fail", observed: "Home" }],
            fromCache: false,
            createdAt: 5_000,
          },
        }}
      />,
    )

    expect(html).toContain("Retry AI report only")
    expect(html).toContain("Uses the saved crawl")
  })
})

describe("OpportunityCard presentation", () => {
  const opportunity: SeoOpportunity = {
    id: "page:/pricing",
    title: "The pricing page loses visitors before checkout",
    category: "conversion",
    priority: "high",
    scope: "page",
    pagePath: "/pricing",
    pages: ["/pricing"],
    discovered: "The crawl found a missing page title on this page.",
    evidence: ["Crawl: Title tag — Home", "Analytics: 40 views, 30 visitors, 20 exits (50% exit rate), 5% conversion."],
    whyItMatters: "Forty views and twenty exits make this a measurable page to improve.",
    whatToImprove: "Write a title that names the plan and the outcome.",
    executionNote: "Pricing copy needs your commercial judgement.",
    requiredInput: "Confirm the plan names and prices.",
  }

  const html = renderToStaticMarkup(<OpportunityCard opportunity={opportunity} onRequest={() => {}} />)

  it("keeps the disclosure working and shows every field", () => {
    expect(html).toContain("<details")
    expect(html).toContain("<summary")
    expect(html).toContain("The pricing page loses visitors before checkout")
    expect(html).toContain("High")
    expect(html).toContain("Conversion")
    expect(html).toContain("/pricing")
    expect(html).toContain("What was discovered")
    expect(html).toContain("Crawl: Title tag — Home")
    expect(html).toContain("Why it matters")
    expect(html).toContain("What should improve")
    expect(html).toContain("Can Atai execute this?")
    expect(html).toContain("Pricing copy needs your commercial judgement.")
    expect(html).toContain("Confirm the plan names and prices.")
    expect(html).toContain("Take this to Suggestions")
  })

  it("marks the priority on the card edge as well as the chip", () => {
    expect(html).toContain("bg-red-500/70")
    expect(html).toContain("border-red-500/25")
  })
})
