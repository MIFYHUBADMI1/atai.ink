import { describe, expect, it } from "vitest"

import type { ProductPageDiagnostic } from "@/lib/analytics/product/page-diagnostics"
import { emptyProductSummary } from "@/lib/analytics/product/summary"
import { buildSeoOptimizationReport, type SeoReportAudit } from "./seo-optimization"

function page(overrides: Partial<ProductPageDiagnostic> = {}): ProductPageDiagnostic {
  return {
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
    ...overrides,
  }
}

function audit(overrides: Partial<SeoReportAudit> = {}): SeoReportAudit {
  return {
    url: "https://shop.example.com",
    status: "completed",
    auditScore: { value: 62 },
    score: { pass: 6, fail: 2, notObserved: 1 },
    pagesCrawled: 5,
    createdAt: 1,
    findings: [
      {
        id: "title",
        label: "Page title",
        status: "fail",
        severity: "high",
        category: "metadata",
        observed: "“Shop” (4 characters)",
        note: "Add a unique <title> to every page.",
        affectedUrls: ["https://shop.example.com/pricing"],
      },
      {
        id: "meta_description",
        label: "Meta description",
        status: "fail",
        severity: "medium",
        category: "metadata",
        note: "Add a meta description summarizing each page.",
      },
    ],
    recommendations: [
      {
        title: "Name the pricing page",
        whyItMatters: "A vague title makes the page look like every other page.",
        action: "Rewrite the title to name the plans and who they are for.",
        findingIds: ["title"],
        priority: "high",
        requiresDeveloper: false,
        pageUrl: "https://shop.example.com/pricing",
        origin: "ai_generated_from_observed_findings",
      },
    ],
    searchVisibility: {
      status: "observed",
      query: "site:shop.example.com",
      results: [{ title: "Pricing", url: "https://shop.example.com/pricing" }],
      note: "A sample, not a ranking.",
      checkedAt: 1,
    },
    ...overrides,
  }
}

function summary() {
  return {
    ...emptyProductSummary(30),
    sessions: 100,
    pageViews: 300,
    visitors: 80,
    conversionRate: 0.05,
  }
}

describe("SEO & conversion report", () => {
  it("ties a page finding to the page's own analytics and the AI fix", () => {
    const report = buildSeoOptimizationReport({ audit: audit(), summary: summary(), pages: [page()] })
    expect(report).not.toBeNull()
    const pricing = report?.pages.find((row) => row.path === "/pricing")
    expect(pricing).toMatchObject({ priority: "high", search: "seen" })
    expect(pricing?.rootCause).toContain("120 page views from 90 visitors")
    expect(pricing?.rootCause).toContain("page title")
    expect(pricing?.fix).toContain("Rewrite the title")
    expect(pricing?.prompt).toContain("https://shop.example.com/pricing")
    expect(pricing?.prompt).toContain("Do not invent rankings")
    expect(report?.overallPrompt).toContain("https://shop.example.com")
    expect(report?.overallPrompt).toContain("100 sessions")
  })

  it("lists an affected page even when analytics has no events for it", () => {
    const report = buildSeoOptimizationReport({ audit: audit(), summary: summary(), pages: [] })
    const pricing = report?.pages.find((row) => row.path === "/pricing")
    expect(pricing?.analytics.views).toBe(0)
    expect(pricing?.rootCause).toContain("No analytics events were recorded")
  })

  it("does not call an empty search sample an indexing failure", () => {
    const report = buildSeoOptimizationReport({
      audit: audit({
        searchVisibility: {
          status: "observed",
          query: "site:shop.example.com",
          results: [],
          note: "Not proof the site is missing from search.",
          checkedAt: 1,
        },
      }),
      summary: summary(),
      pages: [page()],
    })
    const pricing = report?.pages.find((row) => row.path === "/pricing")
    expect(pricing?.search).toBe("not_seen")
    expect(pricing?.rootCause).toContain("not an index-status check")
    expect(report?.limitations.join(" ")).toContain("not Google Search Console")
  })

  it("returns no report until a completed audit exists", () => {
    expect(buildSeoOptimizationReport({ audit: null, summary: summary(), pages: [page()] })).toBeNull()
    expect(
      buildSeoOptimizationReport({ audit: audit({ status: "failed" }), summary: summary(), pages: [page()] }),
    ).toBeNull()
  })
})
