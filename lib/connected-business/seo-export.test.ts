import { afterEach, describe, expect, it, vi } from "vitest"

import type {
  SeoJourneyView,
  SeoJourneyStage,
} from "@/lib/connected-business/seo-journey"
import type { SeoAnalysisReport, SeoFinding } from "@/lib/types/db"
import {
  buildFullSeoClipboardSummary,
  buildFullSeoFixBriefMarkdown,
  type SeoBriefInput,
  type SeoBriefSuggestionFile,
} from "./seo-fix-brief"
import {
  buildSeoExportPayload,
  copyToClipboard,
  seoExportLabel,
} from "./seo-export"

const findings: SeoFinding[] = [
  {
    id: "title",
    label: "Page title",
    status: "fail",
    severity: "high",
    observed: "The pricing page title is empty.",
    affectedUrls: ["https://example.com/pricing"],
  },
]

const analysis: SeoAnalysisReport = {
  headline: "The pricing page is doing the work of the whole site",
  verdict: "One page carries the offer and there is no comparison page.",
  scoreExplanation: "Only three pages were crawled.",
  mostCriticalFinding: {
    title: "The pricing page has no title",
    whyItMatters: "Search results show a URL instead of the plan.",
    evidence: "Title tag missing on /pricing.",
    action: "Write a plan-specific title.",
    findingIds: ["title"],
  },
  issues: [
    {
      title: "Too few public pages",
      severity: "critical",
      evidence: "Three pages were crawled.",
      whyItMatters: "Search engines have little to rank.",
      action: "Publish the plan and comparison pages.",
      findingIds: ["title"],
      pages: ["/pricing"],
    },
  ],
  risks: ["Plan comparison stays invisible to search."],
  whereToWork: [
    {
      area: "Plan clarity",
      why: "The plans are not comparable.",
      action: "Publish a comparison page.",
      findingIds: ["title"],
    },
  ],
  nextSteps: ["Write the pricing title.", "Re-run the crawl."],
}

const stages: SeoJourneyStage[] = [
  "discover",
  "understand",
  "diagnose",
  "opportunities",
  "suggestions",
].map((id, index) => ({
  id: id as SeoJourneyStage["id"],
  number: `0${index + 1}`,
  title: id,
  shortTitle: id,
  description: id,
  available: true,
  summary: id,
}))

const journey: SeoJourneyView = {
  businessId: "biz_1",
  analysis,
  analysisRaw: null,
  analysisParseIssue: null,
  analysisModel: "openrouter/auto",
  hostname: "study.atai.ink",
  verified: true,
  stages,
  evidence: {
    sources: [
      { id: "website", title: "Website reading", status: "complete", summary: "3 pages read", detail: "Home, pricing, about" },
      { id: "technical", title: "Technical crawl", status: "complete", summary: "3 pages crawled", detail: "Same host only" },
      { id: "search", title: "Search sample", status: "complete", summary: "1 result", detail: "site:study.atai.ink" },
      { id: "analytics", title: "Analytics", status: "complete", summary: "12 sessions", detail: "30-day window" },
    ],
    summary: {
      pagesRead: 3,
      pagesCrawled: 3,
      seoScore: 42,
      failedChecks: 5,
      searchStatus: "observed",
      analyticsWindowDays: 30,
      analyticsSessions: 12,
      analyticsVisitors: 9,
      analyticsPageViews: 48,
      analyticsExits: 6,
      analyticsExitRate: 0.5,
      analyticsReporting: true,
      completedSources: 4,
      totalSources: 4,
      canContinue: true,
      partial: false,
      note: "All four sources reported.",
    },
  },
  understanding: {
    available: true,
    freshness: "fresh",
    assessmentGeneratedAt: 1_700_000_000_000,
    assessmentAttemptedAt: 1_700_000_000_000,
    readingCapturedAt: 1_700_000_000_000,
    headline: "A study site",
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
    biggestBottleneck: "Visitors leave /pricing before starting a trial.",
    health: null,
    analytics: { visitors: 9, exits: 6, exitRate: 0.5 },
    searchVisibility: {
      status: "observed",
      query: "site:study.atai.ink",
      results: [{ title: "Pricing — Atai", url: "https://study.atai.ink/pricing" }],
      note: "One page returned.",
      checkedAt: 1_700_000_000_000,
    },
    pages: [
      {
        path: "/pricing",
        url: "https://study.atai.ink/pricing",
        title: "Pricing",
        priority: "high",
        search: "not_seen",
        views: 20,
        visitors: 9,
        exits: 6,
        exitRate: 0.5,
        conversionRate: 0.04,
        findings,
        observed: ["No title tag", "No comparison table"],
        possibleExplanation: "The plan cards do not say who each plan is for.",
        needsInvestigation: "Compare the cards with the questions support receives.",
        fix: "Add a plan-specific title and a comparison table.",
      },
    ],
    siteWideFindings: findings,
    limitations: ["The search sample is not a ranking report."],
  },
  opportunities: [
    {
      id: "opp_1",
      title: "Make the pricing page findable",
      category: "page_seo",
      priority: "high",
      discovered: "The pricing page has no title and is absent from the search sample.",
      evidence: ["No title tag", "Not returned in the sample"],
      whyItMatters: "Buyers search for a plan by name.",
      whatToImprove: "Write a plan-specific title and description.",
      pages: ["/pricing"],
      canAtaiExecute: false,
      executionNote: "A content change on the live site.",
      scope: "page",
      pagePath: "/pricing",
    },
  ],
}

// The health block is required for the grouped metrics; keep it separate so the
// type above stays readable.
const health = {
  score: 42,
  pass: 4,
  fail: 5,
  notObserved: 2,
  pagesCrawled: 3,
  sessions: 12,
  pageViews: 48,
  conversionRate: 0.04,
  sampled: true,
  windowDays: 30,
}

const withHealth: SeoJourneyView = {
  ...journey,
  diagnosis: { ...journey.diagnosis, health },
}

const suggestions: SeoBriefSuggestionFile[] = [
  {
    id: "seos_1",
    title: "Rewrite the pricing page for plan searches",
    scope: "page",
    pagePath: "/pricing",
    focus: null,
    status: "completed",
    createdAt: 1_700_000_100_000,
    content: "# Pricing rewrite\n\nGive each plan one sentence about who it is for.",
    error: null,
  },
  {
    id: "seos_2",
    title: "Add a comparison table",
    scope: "site",
    pagePath: null,
    focus: null,
    status: "generating",
    createdAt: 1_700_000_200_000,
    content: null,
    error: null,
  },
]

const input: SeoBriefInput = {
  businessName: "Atai Study",
  siteUrl: "https://study.atai.ink/",
  journey: withHealth,
  reading: {
    capturedAt: 1_700_000_000_000,
    digest: "Study",
    finalUrl: "https://study.atai.ink/",
    pagesRead: 3,
    charsRead: 900,
    pages: [
      { url: "https://study.atai.ink/", title: "Home", headings: ["Learn"], excerpt: "Home", chars: 300 },
      { url: "https://study.atai.ink/pricing", title: "Pricing", headings: ["Plans"], excerpt: "Plans", chars: 300 },
    ],
  },
  assessment: null,
  audit: {
    url: "https://study.atai.ink/",
    status: "completed",
    score: { pass: 4, fail: 5, notObserved: 2 },
    pagesCrawled: 3,
    findings,
    searchVisibility: journey.diagnosis.searchVisibility,
    createdAt: 1_700_000_000_000,
  },
  generatedAt: 1_700_000_500_000,
  run: {
    verified: true,
    pagesRead: 3,
    assessmentAt: 1_700_000_000_000,
    costCredits: 1_560,
    score: 42,
    analyticsSessions: 12,
    windowDays: 30,
  },
  suggestions,
}

describe("full export coverage", () => {
  it("puts all five stages in the downloaded brief", () => {
    const brief = buildFullSeoFixBriefMarkdown(input)

    // Header and run metadata.
    expect(brief).toContain("study.atai.ink")
    expect(brief).toContain("proved")
    expect(brief).toContain("42/100")
    expect(brief).toContain("1560 credits")
    expect(brief).toContain("reporting")

    // Stage 01.
    expect(brief).toContain("Crawl scope and limits")
    expect(brief).toContain("https://study.atai.ink/pricing")
    expect(brief).toContain("Deep run status")
    expect(brief).toContain("Audit recorded")

    // Stage 02.
    expect(brief).toContain("The pricing page is doing the work of the whole site")
    expect(brief).toContain("Too few public pages")
    expect(brief).toContain("Publish the plan and comparison pages.")

    // Stage 03.
    expect(brief).toContain("Visitors leave /pricing before starting a trial.")
    expect(brief).toContain("Diagnosis metrics by group")
    expect(brief).toContain("Sampled floor")
    expect(brief).toContain("/pricing")
    expect(brief).toContain("Site-wide findings")
    expect(brief).toContain("The search sample is not a ranking report.")

    // Stage 04.
    expect(brief).toContain("Make the pricing page findable")
    expect(brief).toContain("Buyers search for a plan by name.")

    // Stage 05.
    expect(brief).toContain("Co-founder suggestion files (Stage 05)")
    expect(brief).toContain("Rewrite the pricing page for plan searches")
    expect(brief).toContain("Give each plan one sentence about who it is for.")
    expect(brief).toContain("The file body is not available (status: generating).")
  })

  it("puts all five stages in the clipboard summary", () => {
    const clip = buildFullSeoClipboardSummary(input)

    expect(clip).toContain("## Stage 01 — Discover")
    expect(clip).toContain("## Stage 02 — AI Report")
    expect(clip).toContain("## Stage 03 — Diagnosis")
    expect(clip).toContain("## Stage 04 — Opportunities")
    expect(clip).toContain("## Stage 05 — Suggestions")

    expect(clip).toContain("Crawl scope and limits")
    expect(clip).toContain("Too few public pages")
    expect(clip).toContain("Diagnosis metrics by group")
    expect(clip).toContain("Make the pricing page findable")
    expect(clip).toContain("Give each plan one sentence about who it is for.")
  })

  it("labels the stages that have not run instead of dropping them", () => {
    const empty: SeoBriefInput = {
      ...input,
      journey: {
        ...journey,
        analysis: null,
        diagnosis: { ...journey.diagnosis, health: null, pages: [], siteWideFindings: [], searchVisibility: null },
        opportunities: [],
      },
      suggestions: [],
    }

    const brief = buildFullSeoFixBriefMarkdown(empty)
    const clip = buildFullSeoClipboardSummary(empty)
    for (const report of [brief, clip]) {
      expect(report).toContain("No AI report is stored for this audit.")
      expect(report).toContain("No health metric was recorded for this run.")
      expect(report).toContain("No evidence-backed opportunity is available")
      expect(report).toContain("No suggestion file has been generated for this business yet.")
    }
    expect(brief).toContain("No page-level diagnosis is available.")
    expect(clip).toContain("No audited page is available")
  })
})

describe("buildSeoExportPayload", () => {
  it("fetches stage 05 through the loader and returns both formats", async () => {
    const loader = vi.fn().mockResolvedValue(suggestions)
    const payload = await buildSeoExportPayload({ ...input, suggestions: null }, loader, 1_700_000_500_000)

    expect(loader).toHaveBeenCalledWith("biz_1")
    expect(payload.filename).toBe("seo-fix-brief-study.atai.ink-2023-11-14.md")
    expect(payload.markdown).toContain("Give each plan one sentence about who it is for.")
    expect(payload.clipboard).toContain("## Stage 05 — Suggestions")
  })

  it("keeps stages 01–04 when the suggestion files cannot be loaded", async () => {
    const loader = vi.fn().mockRejectedValue(new Error("offline"))
    const payload = await buildSeoExportPayload({ ...input, suggestions: null }, loader, 1_700_000_500_000)

    expect(payload.markdown).toContain("could not be loaded for this export")
    expect(payload.markdown).toContain("Diagnosis metrics by group")
    expect(payload.clipboard).toContain("## Stage 03 — Diagnosis")
  })
})

describe("copyToClipboard", () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it("writes the full report through navigator.clipboard", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal("navigator", { clipboard: { writeText } })

    const text = buildFullSeoClipboardSummary(input)
    await expect(copyToClipboard(text)).resolves.toBe(true)
    expect(writeText).toHaveBeenCalledWith(text)
    expect(writeText.mock.calls[0][0]).toContain("## Stage 05 — Suggestions")
  })

  it("reports failure when the clipboard is unavailable", async () => {
    vi.stubGlobal("navigator", {})
    await expect(copyToClipboard("hello")).resolves.toBe(false)
  })
})

describe("seoExportLabel", () => {
  it("names every state for both exports", () => {
    expect(seoExportLabel("brief", "idle")).toBe("Download fix brief")
    expect(seoExportLabel("brief", "busy")).toBe("Preparing brief…")
    expect(seoExportLabel("brief", "done")).toBe("Brief downloaded")
    expect(seoExportLabel("copy", "idle")).toBe("Copy SEO findings")
    expect(seoExportLabel("copy", "busy")).toBe("Copying…")
    expect(seoExportLabel("copy", "done")).toBe("Copied all 5 stages")
  })
})
