import { describe, expect, it } from "vitest"

import { emptyProductSummary } from "@/lib/analytics/product/summary"
import { buildSeoOptimizationReport, type SeoReportAudit } from "./seo-optimization"
import {
  SEO_JOURNEY_TARGET_EVENT,
  SEO_STEP_META,
  SEO_JOURNEY_STAGES,
  buildSeoJourney,
  parseSeoJourneySession,
  seoStageAccess,
  type SeoJourneyInput,
  type SeoJourneyStage,
} from "./seo-journey"
import type { BusinessAssessment, IntakeWebsiteReading } from "@/lib/types/business-intake"
import type { SeoAnalysisReport } from "@/lib/types/db"

const reading: IntakeWebsiteReading = {
  capturedAt: 2_000,
  digest: "Home\nPricing",
  finalUrl: "https://example.com/",
  pagesRead: 2,
  charsRead: 400,
  pages: [
    { url: "https://example.com/", title: "Home", headings: ["A calmer way to work"], excerpt: "Home copy", chars: 200 },
    { url: "https://example.com/pricing", title: "Pricing", headings: ["Plans"], excerpt: "Pricing copy", chars: 200 },
  ],
}

const assessment: BusinessAssessment = {
  generatedAt: 3_000,
  understanding: "A small studio selling a focused workflow tool.",
  currentPosition: "The site explains the tool but the pricing path is thin.",
  priorities: [
    {
      title: "Clarify the pricing page",
      explanation: "The page does not say who each plan is for.",
      whyItMatters: "Visitors cannot choose a plan.",
      expectedOutcome: "A clearer plan choice.",
      priority: "immediate",
      ataiSection: "Growth",
      route: "/business/biz_1/growth",
      executableNow: false,
    },
  ],
  strengths: [{ title: "Clear homepage", detail: "The homepage names the outcome.", basis: "observed" }],
  challenges: [{ title: "Thin pricing", detail: "The pricing page has little content.", basis: "observed" }],
  growthOpportunities: [],
  technicalOpportunities: [],
  marketingOpportunities: [],
  actionPlan: [],
  openQuestions: ["Which plan is the primary offer?"],
  evidence: { websiteAnalysed: true, pagesCrawled: 2, ownerDescription: true, domainVerified: true },
}

const audit: SeoReportAudit = {
  url: "https://example.com/",
  status: "completed",
  auditScore: {
    value: 62,
    version: "1.1",
    passedWeight: 6,
    failedWeight: 4,
    notApplicable: 1,
  },
  score: { pass: 4, fail: 2, notObserved: 1 },
  findings: [
    {
      id: "title",
      label: "Page title",
      status: "fail",
      observed: "Pricing",
      affectedUrls: ["https://example.com/pricing"],
    },
    {
      id: "https",
      label: "HTTPS",
      status: "fail",
      observed: "Not served over HTTPS",
      affectedUrls: [],
    },
  ],
  recommendations: [],
  searchVisibility: {
    status: "observed",
    query: "site:example.com",
    results: [{ title: "Home", url: "https://example.com/" }],
    note: "A small sample, not a ranking report.",
    checkedAt: 5_000,
  },
  pagesCrawled: 2,
  createdAt: 5_000,
}

const analytics = {
  ...emptyProductSummary(30),
  sessions: 20,
  pageViews: 45,
  visitors: 17,
  conversionRate: 0.1,
}

const pages = [
  {
    path: "/pricing",
    views: 20,
    sessions: 14,
    visitors: 12,
    exits: 9,
    exitRate: 0.64,
    clicks: 4,
    deadClicks: 0,
    rageClicks: 0,
    conversions: 0,
    converters: 0,
    conversionRate: 0,
  },
]

const report = buildSeoOptimizationReport({ audit, summary: analytics, pages })!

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

function input(overrides: Partial<SeoJourneyInput> = {}): SeoJourneyInput {
  return {
    businessId: "biz_1",
    hostname: "example.com",
    verified: true,
    reading,
    assessment,
    auditStatus: "completed",
    auditCreatedAt: 5_000,
    report,
    analysis,
    analytics,
    auditEnabled: true,
    auditReady: true,
    ...overrides,
  }
}

const stages: SeoJourneyStage[] = SEO_JOURNEY_STAGES.map((stage) => ({ ...stage, available: true, summary: "" }))

describe("seoStageAccess", () => {
  it("lets the founder go back to an earlier stage", () => {
    const access = seoStageAccess({
      stages,
      active: "diagnose",
      completed: new Set(["discover", "understand"]),
      id: "discover",
    })

    expect(access).toEqual({ selectable: true, completesActive: false })
  })

  it("reopens an earlier completed stage without completing anything", () => {
    const access = seoStageAccess({
      stages,
      active: "understand",
      completed: new Set(["discover"]),
      id: "discover",
    })

    expect(access).toEqual({ selectable: true, completesActive: false })
  })

  it("reopens a completed step that sits ahead of the active one", () => {
    const access = seoStageAccess({
      stages,
      active: "diagnose",
      completed: new Set(["suggestions"]),
      id: "suggestions",
    })

    expect(access).toEqual({ selectable: true, completesActive: false })
  })

  it("opens the next stage and marks the active one complete", () => {
    const access = seoStageAccess({
      stages,
      active: "understand",
      completed: new Set(["discover"]),
      id: "diagnose",
    })

    expect(access).toEqual({ selectable: true, completesActive: true })
  })

  it("does not let the founder skip an unfinished stage", () => {
    const access = seoStageAccess({
      stages,
      active: "discover",
      completed: new Set(),
      id: "diagnose",
    })

    expect(access.selectable).toBe(false)
    expect(access.reason).toBe("Finish the current stage first.")
  })

  it("unlocks completed stages for review once every stage is complete", () => {
    const all = new Set(stages.map((stage) => stage.id))
    const access = seoStageAccess({ stages, active: "suggestions", completed: all, id: "discover" })

    expect(access).toEqual({ selectable: true, completesActive: false })
  })

  it("keeps an unavailable stage closed even when it is the next one", () => {
    const blocked = stages.map((stage) => (stage.id === "diagnose" ? { ...stage, available: false, blockedReason: "Run the crawl first." } : stage))
    const access = seoStageAccess({
      stages: blocked,
      active: "understand",
      completed: new Set(["discover"]),
      id: "diagnose",
    })

    expect(access.selectable).toBe(false)
    expect(access.reason).toBe("Run the crawl first.")
  })
})

describe("parseSeoJourneySession", () => {
  const available = { understand: true, diagnose: true, opportunities: true, suggestions: true }

  it("restores the saved view and selected suggestion", () => {
    expect(
      parseSeoJourneySession(
        { active: "understand", subview: "suggestions", selectedSuggestionId: "seos_1" },
        available,
      ),
    ).toEqual({ active: "understand", subview: "suggestions", selectedSuggestionId: "seos_1" })
  })

  it("does not reopen a view whose evidence is gone", () => {
    expect(
      parseSeoJourneySession(
        { active: "understand", subview: "suggestions", selectedSuggestionId: "seos_1" },
        { ...available, understand: false, suggestions: false },
      ),
    ).toEqual({ selectedSuggestionId: "seos_1" })
  })

  it("ignores unknown views and keeps an explicit empty selection", () => {
    expect(parseSeoJourneySession({ active: "nonsense", subview: "nonsense", selectedSuggestionId: null }, available)).toEqual({
      selectedSuggestionId: null,
    })
    expect(parseSeoJourneySession(null, available)).toEqual({})
  })
})

describe("buildSeoJourney", () => {
  it("starts at Discover & Scan and exposes the later stages only when their evidence exists", () => {
    const journey = buildSeoJourney(input())
    expect(journey.stages.map((stage) => stage.id)).toEqual([
      "discover",
      "understand",
      "diagnose",
      "opportunities",
      "suggestions",
    ])
    expect(journey.stages[0].id).toBe("discover")
    expect(journey.stages.every((stage) => stage.available)).toBe(true)
    expect(journey.evidence.sources.map((source) => source.status)).toEqual([
      "completed",
      "completed",
      "completed",
      "completed",
    ])
  })

  it("does not open Understand until the strict AI report exists", () => {
    const journey = buildSeoJourney(input({ analysis: null }))
    const understand = journey.stages.find((stage) => stage.id === "understand")

    expect(understand?.available).toBe(false)
    expect(understand?.blockedReason).toContain("AI report")
  })

  it("keeps evidence sources independent when the crawl is missing", () => {
    const journey = buildSeoJourney(
      input({ report: null, auditStatus: "failed", auditCreatedAt: 6_000 }),
    )
    expect(journey.evidence.sources.find((source) => source.id === "website")?.status).toBe("completed")
    expect(journey.evidence.sources.find((source) => source.id === "technical")?.status).toBe("failed")
    expect(journey.evidence.sources.find((source) => source.id === "search")?.status).toBe("waiting")
    expect(journey.stages.find((stage) => stage.id === "diagnose")?.available).toBe(false)
    expect(journey.stages.find((stage) => stage.id === "opportunities")?.available).toBe(false)
    expect(journey.stages.find((stage) => stage.id === "suggestions")?.available).toBe(false)
  })

  it("marks an assessment older than the fresh reading as needing an update", () => {
    const journey = buildSeoJourney(
      input({
        assessment: { ...assessment, generatedAt: 1_000_000 },
        reading: { ...reading, capturedAt: 2_000_000 },
      }),
    )
    expect(journey.understanding.freshness).toBe("needs_update")
    expect(journey.understanding.groups.find((group) => group.id === "needs_update")?.items.length).toBeGreaterThan(0)
  })

  it("treats an assessment generated after the fresh reading as current", () => {
    const journey = buildSeoJourney(
      input({
        assessment: { ...assessment, generatedAt: 3_000_000, understanding: "The refreshed understanding." },
        reading: { ...reading, capturedAt: 2_000_000 },
        assessmentAttemptedAt: 2_900_000,
      }),
    )

    expect(journey.understanding.freshness).toBe("fresh")
    expect(journey.understanding.previousUnderstanding).toBe("The refreshed understanding.")
    expect(journey.understanding.assessmentAttemptedAt).toBe(2_900_000)
    expect(journey.understanding.disclosure.some((line) => line.includes("disagree on time"))).toBe(false)
  })

  it("does not repeat the stored summary or priorities inside the evidence groups", () => {
    const journey = buildSeoJourney(
      input({
        assessment: { ...assessment, generatedAt: 1_000_000 },
        reading: { ...reading, capturedAt: 2_000_000 },
      }),
    )
    expect(journey.understanding.groups.some((group) => group.id === "previously_established")).toBe(false)
    const groupText = JSON.stringify(journey.understanding.groups)
    expect(groupText).not.toContain(assessment.understanding)
    expect(groupText).not.toContain(assessment.currentPosition)
    expect(groupText).not.toContain(assessment.priorities[0].title)
  })

  it("builds an understanding from the reading when no assessment exists", () => {
    const journey = buildSeoJourney(input({ assessment: null }))
    expect(journey.understanding.freshness).toBe("no_assessment")
    expect(journey.understanding.groups.find((group) => group.id === "confirmed")?.items.length).toBe(2)
    expect(journey.understanding.groups.find((group) => group.id === "requires_confirmation")?.items.length).toBeGreaterThan(0)
  })

  it("derives page and site opportunities from the report, with evidence attached", () => {
    const journey = buildSeoJourney(input())
    expect(journey.opportunities.some((opportunity) => opportunity.scope === "page")).toBe(true)
    expect(journey.opportunities.some((opportunity) => opportunity.scope === "site")).toBe(true)
    for (const opportunity of journey.opportunities) {
      expect(opportunity.evidence.length).toBeGreaterThan(0)
      expect(opportunity.canAtaiExecute).toBe(false)
    }
  })

  it("does not offer opportunities or suggestions without a completed crawl", () => {
    const journey = buildSeoJourney(input({ report: null, auditStatus: null }))
    expect(journey.opportunities).toEqual([])
    expect(journey.diagnosis.available).toBe(false)
    expect(journey.stages.find((stage) => stage.id === "suggestions")?.blockedReason).toBeTruthy()
  })
})

describe("SEO_STEP_META", () => {
  it("names the five steps in journey order", () => {
    expect(SEO_STEP_META.map((step) => step.label)).toEqual([
      "Discover",
      "AI Report",
      "Diagnosis",
      "Opportunities",
      "Suggestions",
    ])
    expect(SEO_STEP_META.map((step) => step.id)).toEqual([
      "discover",
      "understand",
      "diagnose",
      "opportunities",
      "suggestions",
    ])
  })

  it("shares one trigger event with the page hero", () => {
    expect(SEO_JOURNEY_TARGET_EVENT).toBe("atai:seo-journey:target")
  })
})
