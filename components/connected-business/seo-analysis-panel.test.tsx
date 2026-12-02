import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

import { emptyProductSummary } from "@/lib/analytics/product/summary"
import { buildSeoJourney } from "@/lib/connected-business/seo-journey"
import type { SeoBriefInput } from "@/lib/connected-business/seo-fix-brief"
import type { SeoAnalysisReport } from "@/lib/types/db"
import { SeoAnalysisPanel } from "./seo-analysis-panel"
import { SeoSpecialistProvider } from "./seo-specialist-panel"

const brief: SeoBriefInput = {
  businessName: "Atai Study",
  siteUrl: "https://study.atai.ink/",
  journey: buildSeoJourney({
    businessId: "biz_1",
    hostname: "study.atai.ink",
    verified: true,
    reading: null,
    assessment: null,
    auditStatus: null,
    report: null,
    analysis: null,
    analytics: emptyProductSummary(30),
    auditEnabled: true,
    auditReady: true,
  }),
  reading: null,
  assessment: null,
  audit: null,
}

function renderPanel() {
  return renderToStaticMarkup(
    <SeoSpecialistProvider
      businessId="biz_1"
      hostname="study.atai.ink"
      score={30}
      briefInput={brief}
      audit={{ cost: 0, available: 0, ready: true }}
    >
      <SeoAnalysisPanel analysis={analysis} score={30} pagesCrawled={1} failedChecks={5} businessId="biz_1" />
    </SeoSpecialistProvider>,
  )
}

const analysis: SeoAnalysisReport = {
  headline: "Atai Study is not SEO-ready",
  verdict: "Crawl coverage and search discovery are unverified.",
  scoreExplanation: "The crawl verified fewer than five public pages.",
  mostCriticalFinding: {
    title: "No page returned in the search sample",
    whyItMatters: "Prospective learners cannot find the site.",
    evidence: "The search sample returned 0 results.",
    action: "Check indexability, robots.txt and sitemap.",
    findingIds: ["search_visibility"],
  },
  issues: [
    {
      title: "Too few public pages",
      severity: "critical",
      evidence: "Only one page was reached.",
      whyItMatters: "A one-page site cannot be assessed fairly.",
      action: "Publish the main public pages and re-crawl.",
      findingIds: ["site_breadth"],
      pages: ["/courses", "/pricing"],
    },
  ],
  risks: ["Search visibility stays unproven."],
  whereToWork: [
    {
      area: "Public page reachability",
      why: "The crawl could not reach enough pages.",
      action: "Make the main pages crawlable and re-crawl.",
      findingIds: ["site_breadth"],
    },
  ],
  nextSteps: ["Confirm which pages should be public.", "Re-run the crawl and search sample."],
}

describe("SeoAnalysisPanel", () => {
  it("shows the score and a step-by-step plan instead of one text block", () => {
    const html = renderPanel()

    expect(html).toContain("SEO score")
    expect(html).toContain("30")
    expect(html).toContain("1 page crawled")
    expect(html).toContain("5 failing checks")
    expect(html).toContain("What to do next")
    expect(html).toContain("steps done")
    expect(html).toContain("Fix prompt")
    expect(html).toContain("Mark done")
    expect(html).toContain("Expand")
    expect(html).toContain("Public page reachability")
    expect(html).toContain("Ask SEO specialist")
    expect(html).not.toContain("Ask co-founder")
    expect(html).not.toContain("/cofounder?scope=business")
  })

  it("keeps issue details collapsed until the founder expands them", () => {
    const html = renderToStaticMarkup(
      <SeoAnalysisPanel analysis={analysis} score={30} pagesCrawled={1} failedChecks={5} businessId="biz_1" />,
    )

    expect(html).toContain("Too few public pages")
    expect(html).not.toContain("Only one page was reached.")
    expect(html).toContain("Expand")
  })
})
