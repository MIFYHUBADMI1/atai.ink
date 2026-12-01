import { describe, expect, it } from "vitest"

import type { SeoJourneyView } from "@/lib/connected-business/seo-journey"
import type { SeoAnalysisReport, SeoFinding } from "@/lib/types/db"
import { buildSeoFixBrief, seoFixBriefFilename, type SeoBriefAudit } from "./seo-fix-brief"

const findings: SeoFinding[] = [
  {
    id: "title",
    label: "Page title",
    status: "fail",
    severity: "high",
    observed: "The homepage title is empty.",
    affectedUrls: ["https://example.com/"],
  },
  {
    id: "canonical",
    label: "Canonical URL",
    status: "not_observed",
    severity: "info",
    note: "The crawl could not read the canonical tag.",
  },
  {
    id: "https",
    label: "Uses HTTPS",
    status: "pass",
    severity: "high",
  },
]

const analysis: SeoAnalysisReport = {
  headline: "The site is not SEO-ready yet",
  verdict: "Crawl coverage and search discovery are unverified.",
  scoreExplanation: "The crawl verified fewer than five public pages.",
  mostCriticalFinding: {
    title: "No page returned in the search sample",
    whyItMatters: "Prospective learners cannot find the site.",
    evidence: "The search sample returned 0 results.",
    action: "Check indexability, robots.txt and sitemap.",
    findingIds: ["title"],
  },
  issues: [
    {
      title: "Too few public pages",
      severity: "critical",
      evidence: "Only one page was reached.",
      whyItMatters: "A one-page site cannot be assessed fairly.",
      action: "Publish the main public pages and re-crawl.",
      findingIds: ["title"],
      pages: ["/courses", "/pricing"],
    },
  ],
  risks: ["Search visibility stays unproven."],
  whereToWork: [
    {
      area: "Public page reachability",
      why: "The crawl could not reach enough pages.",
      action: "Make the main pages crawlable and re-crawl.",
      findingIds: ["title"],
    },
  ],
  nextSteps: ["Confirm which pages should be public.", "Re-run the crawl and search sample."],
}

const audit: SeoBriefAudit = {
  url: "https://example.com/",
  status: "completed",
  score: { pass: 1, fail: 1, notObserved: 1 },
  pagesCrawled: 1,
  findings,
  searchVisibility: {
    status: "observed",
    query: "site:example.com",
    results: [],
    note: "The site-restricted sample returned no page.",
    checkedAt: 1_700_000_000_000,
  },
  createdAt: 1_700_000_000_000,
}

function journey(overrides: Partial<SeoJourneyView> = {}): SeoJourneyView {
  return {
    businessId: "biz_1",
    analysis,
    analysisRaw: null,
    analysisParseIssue: null,
    analysisModel: "test-model",
    hostname: "example.com",
    verified: true,
    stages: [],
    evidence: {
      sources: [
        { id: "website", title: "Website reading", status: "completed", summary: "1 page read", detail: "Homepage read." },
      ],
      summary: {
        pagesRead: 1,
        pagesCrawled: 1,
        seoScore: 30,
        failedChecks: 1,
        searchStatus: "observed",
        analyticsWindowDays: 30,
        analyticsSessions: 4,
        analyticsVisitors: 3,
        analyticsPageViews: 10,
        analyticsExits: 2,
        analyticsExitRate: 0.5,
        analyticsReporting: true,
        completedSources: 1,
        totalSources: 4,
        canContinue: true,
        partial: true,
        note: "Some sources are unavailable.",
      },
    },
    understanding: {
      available: true,
      freshness: "current",
      assessmentGeneratedAt: 1_700_000_000_000,
      assessmentAttemptedAt: 1_700_000_000_000,
      readingCapturedAt: 1_700_000_000_000,
      headline: "A study site",
      previousUnderstanding: "The previous read described a study site.",
      currentPosition: "The site has one public page.",
      groups: [],
      strengths: [],
      challenges: [],
      opportunities: [],
      actionPlan: [],
      openQuestions: [],
      disclosure: [],
    },
    diagnosis: {
      available: true,
      biggestBottleneck: "The crawl reached only one page.",
      health: null,
      analytics: { visitors: 3, exits: 2, exitRate: 0.5 },
      searchVisibility: audit.searchVisibility ?? null,
      pages: [
        {
          path: "/",
          url: "https://example.com/",
          title: null,
          priority: "high",
          search: "not_seen",
          views: 10,
          visitors: 3,
          exits: 2,
          exitRate: 0.5,
          conversionRate: 0,
          findings,
          observed: ["One page reached"],
          possibleExplanation: "The navigation may not link public pages.",
          needsInvestigation: "Check the crawl and internal links.",
          fix: "Link the public pages from the homepage.",
        },
      ],
      siteWideFindings: findings,
      limitations: ["Search sample is not a ranking report."],
    },
    opportunities: [
      {
        id: "opp_1",
        title: "Make the course pages reachable",
        category: "site_wide_growth",
        priority: "high",
        discovered: "The crawl reached one page.",
        evidence: ["Only one page was crawled."],
        whyItMatters: "Crawlers cannot index pages they cannot reach.",
        whatToImprove: "Link the course pages from the homepage.",
        pages: ["/courses"],
        canAtaiExecute: false,
        executionNote: "A developer must change the navigation.",
        scope: "site",
      },
    ],
    ...overrides,
  }
}

const reading = {
  capturedAt: 1_700_000_000_000,
  digest: "Homepage: Atai Study",
  pages: [
    {
      url: "https://example.com/",
      title: "Atai Study",
      headings: ["Learn to code"],
      excerpt: "Atai Study teaches practical coding.",
      chars: 120,
    },
  ],
  pagesRead: 1,
  charsRead: 120,
}

describe("buildSeoFixBrief", () => {
  it("includes the evidence, the AI report and the implementation playbook", () => {
    const brief = buildSeoFixBrief({
      businessName: "Atai Study",
      siteUrl: "https://example.com/",
      journey: journey(),
      reading,
      assessment: null,
      audit,
      generatedAt: 1_700_000_000_000,
    })

    expect(brief).toContain("# SEO and AI visibility fix brief — example.com")
    expect(brief).toContain("Full audit findings")
    expect(brief).toContain("Page title")
    expect(brief).toContain("Canonical URL")
    expect(brief).toContain("The AI report")
    expect(brief).toContain("Too few public pages")
    expect(brief).toContain("Pages read from the site")
    expect(brief).toContain("Atai Study teaches practical coding.")
    expect(brief).toContain("Previous understanding")
    expect(brief).toContain("Analytics and diagnosis")
    expect(brief).toContain("sitemap.xml")
    expect(brief).toContain("robots.txt")
    expect(brief).toContain("llms.txt")
    expect(brief).toContain("JSON-LD")
    expect(brief).toContain("Core Web Vitals")
    expect(brief).toContain("Step-by-step execution plan")
    expect(brief).toContain("Acceptance checklist")
    expect(brief).toContain("Do not fabricate rankings")
  })

  it("keeps a raw AI reply instead of pretending there is no report", () => {
    const brief = buildSeoFixBrief({
      businessName: "Atai Study",
      siteUrl: "https://example.com/",
      journey: journey({
        analysis: null,
        analysisRaw: "The homepage has no title. Add a clear title.",
        analysisParseIssue: "The reply was not valid JSON.",
      }),
      reading,
      assessment: null,
      audit,
      generatedAt: 1_700_000_000_000,
    })

    expect(brief).toContain("The homepage has no title. Add a clear title.")
    expect(brief).toContain("The reply was not valid JSON.")
  })

  it("creates a safe markdown filename", () => {
    expect(seoFixBriefFilename("https://Study.Example.com/path", 1_700_000_000_000)).toBe(
      "seo-fix-brief-study.example.com-2023-11-14.md",
    )
    expect(seoFixBriefFilename(null, 1_700_000_000_000)).toBe("seo-fix-brief-site-2023-11-14.md")
  })
})
