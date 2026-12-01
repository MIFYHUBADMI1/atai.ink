import { describe, expect, it } from "vitest"
import { renderToStaticMarkup } from "react-dom/server"

import { SeoOptimizationReportView } from "./seo-optimization-report"
import type { SeoOptimizationReport } from "@/lib/connected-business/seo-optimization"

function report(): SeoOptimizationReport {
  return {
    generatedAt: 1,
    auditUrl: "https://shop.example.com",
    auditAt: 1,
    health: {
      score: 62,
      pass: 6,
      fail: 2,
      notObserved: 1,
      pagesCrawled: 5,
      sessions: 100,
      pageViews: 300,
      conversionRate: 0.05,
      sampled: false,
      windowDays: 30,
    },
    biggestBottleneck: "/pricing is the first page to fix: 120 views and 60 exits.",
    pages: [
      {
        path: "/pricing",
        url: "https://shop.example.com/pricing",
        analytics: {
          path: "/pricing",
          views: 120,
          sessions: 100,
          visitors: 90,
          exits: 60,
          exitRate: 0.6,
          clicks: 20,
          deadClicks: 3,
          rageClicks: 1,
          conversions: 4,
          converters: 4,
          conversionRate: 0.044,
        },
        findings: [{ id: "title", label: "Page title", status: "fail", severity: "high" }],
        search: "seen",
        rootCause: "In the last 30 days this page had 120 views and 60 exits.",
        fix: "Rewrite the title to name the plans.",
        priority: "high",
        prompt: "Help me improve https://shop.example.com/pricing",
      },
    ],
    siteWideFindings: [{ id: "meta_description", label: "Meta description", status: "fail" }],
    searchVisibility: {
      status: "observed",
      query: "site:shop.example.com",
      results: [{ title: "Pricing", url: "https://shop.example.com/pricing" }],
      note: "A sample, not a ranking.",
      checkedAt: 1,
    },
    overallPrompt: "Act as my SEO and conversion co-founder.",
    limitations: ["The search sample is not Google Search Console."],
  }
}

describe("SEO optimization report view", () => {
  it("renders the page diagnosis and both co-founder prompt buttons", () => {
    const html = renderToStaticMarkup(<SeoOptimizationReportView businessId="biz-1" report={report()} />)

    expect(html).toContain("/pricing")
    expect(html).toContain("In the last 30 days this page had 120 views")
    expect(html).toContain("Get Recommended Suggestion &amp; Fix Prompt for This Page")
    expect(html).toContain("Get Recommended Suggestion Prompt to Improve Overall Site Visibility")
    expect(html).toContain("scope=business")
    expect(html).toContain("scopeId=biz-1")
    expect(html).toContain("prompt=Help+me+improve")
  })

  it("sends the founder to the crawl when no completed audit exists", () => {
    const html = renderToStaticMarkup(<SeoOptimizationReportView businessId="biz-1" report={null} />)

    expect(html).toContain("Run the crawl first")
    expect(html).toContain('href="#seo-audit"')
  })
})
