import type { ProductSummary } from "@/lib/analytics/product/summary"
import type {
  AssessmentFinding,
  BusinessAssessment,
  IntakeStageStatus,
  IntakeWebsiteReading,
} from "@/lib/types/business-intake"
import type { SeoAnalysisReport, SeoFinding, SeoSearchVisibility } from "@/lib/types/db"
import type {
  SeoOptimizationPage,
  SeoOptimizationReport,
  SeoPagePriority,
} from "@/lib/connected-business/seo-optimization"

/**
 * The pure view model for the two-stage SEO & conversion journey. The second
 * stage owns four in-place views (Understand, Diagnosis, Opportunities,
 * Suggestions) so the founder does not walk three separate top-level steps.
 *
 * The page, not the model, resolves the business and fetches evidence. This
 * module only decides what the founder can see and what each stage can honestly
 * claim. That keeps the progression testable without a browser or a database.
 */

export const SEO_JOURNEY_STAGES = [
  {
    id: "discover",
    number: "01",
    title: "Discover & Scan",
    shortTitle: "Discover",
    description: "Read the site, crawl it, sample search and gather analytics.",
  },
  {
    id: "understand",
    number: "02",
    title: "Understand the Business",
    shortTitle: "Understand",
    description: "Read the strict AI report: score, findings, risks and what to do next.",
  },
  {
    id: "diagnose",
    number: "03",
    title: "Diagnose the Problems",
    shortTitle: "Diagnose",
    description: "Connect technical findings with visitor behaviour.",
  },
  {
    id: "opportunities",
    number: "04",
    title: "Discover Opportunities",
    shortTitle: "Opportunities",
    description: "Turn the diagnosis into evidence-backed improvements.",
  },
  {
    id: "suggestions",
    number: "05",
    title: "Suggestions & Improvement Plans",
    shortTitle: "Suggestions",
    description: "Ask the co-founder for a detailed, persistent plan.",
  },
] as const

export type SeoJourneyStageId = (typeof SEO_JOURNEY_STAGES)[number]["id"]

/**
 * The second stage owns the three follow-up views. They are tabs inside
 * Understand, not separate top-level steps, so the founder reads the report
 * and then moves through diagnosis, opportunities and suggestions in place.
 */
export const SEO_UNDERSTAND_VIEWS = [
  { id: "understand", label: "Understand", description: "The strict AI report: score, findings, risks and next actions." },
  { id: "diagnose", label: "Diagnosis", description: "Connect technical findings with visitor behaviour." },
  { id: "opportunities", label: "Opportunities", description: "Evidence-backed improvements, not a generic checklist." },
  { id: "suggestions", label: "Suggestions", description: "Ask the co-founder for a persistent improvement plan." },
] as const

export type SeoUnderstandView = (typeof SEO_UNDERSTAND_VIEWS)[number]["id"]

/**
 * The five steps the workspace shows in one bar. The stage titles stay long for
 * headings and footers; these are the labels a founder scans.
 */
export const SEO_STEP_META = [
  { id: "discover", label: "Discover", hint: "Evidence & crawl" },
  { id: "understand", label: "AI Report", hint: "Strict analysis" },
  { id: "diagnose", label: "Diagnosis", hint: "Bottlenecks & pages" },
  { id: "opportunities", label: "Opportunities", hint: "Supported by evidence" },
  { id: "suggestions", label: "Suggestions", hint: "Co-founder files" },
] as const

export type SeoStepMeta = (typeof SEO_STEP_META)[number]

export function seoStepMeta(id: SeoJourneyStageId): SeoStepMeta {
  return SEO_STEP_META.find((step) => step.id === id) ?? SEO_STEP_META[0]
}

/** The page hero asks the journey to reveal the audit runner; both are client
 * components under one page, so a window event is the only shared channel. */
export const SEO_JOURNEY_TARGET_EVENT = "atai:seo-journey:target"

export interface SeoJourneySessionSnapshot {
  active: "discover" | "understand"
  subview: SeoUnderstandView
  selectedSuggestionId: string | null
}

/**
 * Restore only a view that still has evidence behind it. A saved Suggestions
 * tab must not reopen when the current crawl has no opportunities, and a
 * suggestion id must not select a file that no longer exists.
 */
export function parseSeoJourneySession(
  value: unknown,
  availability: Record<SeoUnderstandView, boolean>,
): Partial<SeoJourneySessionSnapshot> {
  if (!value || typeof value !== "object") return {}
  const record = value as Record<string, unknown>
  const active =
    record.active === "discover"
      ? "discover"
      : record.active === "understand" && availability.understand
        ? "understand"
        : undefined
  const subview =
    typeof record.subview === "string" &&
    SEO_UNDERSTAND_VIEWS.some((view) => view.id === record.subview && availability[view.id])
      ? (record.subview as SeoUnderstandView)
      : undefined
  const selectedSuggestionId =
    record.selectedSuggestionId === null
      ? null
      : typeof record.selectedSuggestionId === "string"
        ? record.selectedSuggestionId
        : undefined
  return {
    ...(active ? { active } : {}),
    ...(subview ? { subview } : {}),
    ...(selectedSuggestionId !== undefined ? { selectedSuggestionId } : {}),
  }
}

export type SeoEvidenceStatus =
  | "waiting"
  | "running"
  | "completed"
  | "partial"
  | "failed"
  | "unavailable"

export interface SeoEvidenceSource {
  id: "website" | "technical" | "search" | "analytics"
  title: string
  status: SeoEvidenceStatus
  summary: string
  detail: string
  observedAt?: number
}

export interface SeoExaminationSummary {
  pagesRead: number
  pagesCrawled: number | null
  seoScore: number | null
  failedChecks: number | null
  searchStatus: "observed" | "unavailable" | "not_run"
  analyticsWindowDays: number
  analyticsSessions: number
  analyticsVisitors: number
  analyticsPageViews: number
  analyticsExits: number
  analyticsExitRate: number
  analyticsReporting: boolean
  completedSources: number
  totalSources: number
  canContinue: boolean
  partial: boolean
  note: string
}

export interface SeoJourneyStage {
  id: SeoJourneyStageId
  number: string
  title: string
  shortTitle: string
  description: string
  available: boolean
  blockedReason?: string
  summary: string
}

export interface SeoStageAccess {
  /** The navigator may open this stage now. The active stage is always openable. */
  selectable: boolean
  /** Moving here means the active stage is finished. */
  completesActive: boolean
  reason?: string
}

/**
 * The journey is forward-only until every stage is complete. A finished stage
 * is marked complete and cannot be reopened while work remains; once all
 * stages are done the completed stages unlock for review.
 */
export function seoStageAccess(input: {
  stages: SeoJourneyStage[]
  active: SeoJourneyStageId
  completed: ReadonlySet<SeoJourneyStageId>
  id: SeoJourneyStageId
}): SeoStageAccess {
  const index = input.stages.findIndex((stage) => stage.id === input.id)
  if (index < 0) return { selectable: false, completesActive: false, reason: "That stage does not exist." }
  const stage = input.stages[index]
  if (!stage.available) {
    return { selectable: false, completesActive: false, ...(stage.blockedReason ? { reason: stage.blockedReason } : {}) }
  }
  if (input.id === input.active) return { selectable: true, completesActive: false }

  const allCompleted = input.stages.every((candidate) => input.completed.has(candidate.id))
  if (allCompleted) {
    return input.completed.has(input.id)
      ? { selectable: true, completesActive: false }
      : { selectable: false, completesActive: false, reason: "Complete this stage before reviewing the journey." }
  }

  if (input.completed.has(input.id)) {
    return {
      selectable: false,
      completesActive: false,
      reason: "Completed stages unlock for review after you finish all stages.",
    }
  }

  const activeIndex = input.stages.findIndex((candidate) => candidate.id === input.active)
  if (index === activeIndex + 1) return { selectable: true, completesActive: true }
  if (index > activeIndex) {
    return { selectable: false, completesActive: false, reason: "Finish the current stage first." }
  }
  return { selectable: false, completesActive: false, reason: "This stage is already behind you." }
}

export type UnderstandingFreshness =
  | "fresh"
  | "needs_update"
  | "no_assessment"
  | "no_reading"
  | "no_evidence"

export interface UnderstandingGroup {
  id: "confirmed" | "previously_established" | "needs_update" | "no_longer_supported" | "requires_confirmation"
  title: string
  description: string
  items: Array<{
    title: string
    detail: string
    basis?: AssessmentFinding["basis"]
    evidence?: string
  }>
}

export interface BusinessUnderstanding {
  available: boolean
  freshness: UnderstandingFreshness
  assessmentGeneratedAt: number | null
  assessmentAttemptedAt: number | null
  readingCapturedAt: number | null
  headline: string
  previousUnderstanding?: string
  currentPosition?: string
  groups: UnderstandingGroup[]
  strengths: AssessmentFinding[]
  challenges: AssessmentFinding[]
  opportunities: AssessmentFinding[]
  actionPlan: BusinessAssessment["actionPlan"]
  openQuestions: string[]
  disclosure: string[]
}

export type SeoOpportunityCategory =
  | "homepage_seo"
  | "page_seo"
  | "website_content"
  | "search_visibility"
  | "conversion"
  | "visitor_experience"
  | "technical_website"
  | "site_wide_growth"

export interface SeoOpportunity {
  id: string
  title: string
  category: SeoOpportunityCategory
  priority: SeoPagePriority
  discovered: string
  evidence: string[]
  whyItMatters: string
  whatToImprove: string
  pages: string[]
  canAtaiExecute: boolean
  executionNote: string
  requiredInput?: string
  scope: "page" | "site"
  pagePath?: string
}

export interface SeoDiagnosisPage {
  path: string
  url: string
  title: string | null
  priority: SeoPagePriority
  search: "seen" | "not_seen" | "unknown"
  views: number
  visitors: number
  exits: number
  exitRate: number
  conversionRate: number
  findings: SeoFinding[]
  observed: string[]
  possibleExplanation: string
  needsInvestigation: string
  fix: string
}

export interface SeoJourneyDiagnosis {
  available: boolean
  blockedReason?: string
  biggestBottleneck: string
  health: SeoOptimizationReport["health"] | null
  analytics: { visitors: number; exits: number; exitRate: number } | null
  searchVisibility: SeoSearchVisibility | null
  pages: SeoDiagnosisPage[]
  siteWideFindings: SeoFinding[]
  limitations: string[]
}

export interface SeoJourneyView {
  businessId: string
  analysis: SeoAnalysisReport | null
  analysisRaw: string | null
  analysisParseIssue: string | null
  analysisModel: string | null
  hostname: string | null
  verified: boolean
  stages: SeoJourneyStage[]
  evidence: {
    sources: SeoEvidenceSource[]
    summary: SeoExaminationSummary
  }
  understanding: BusinessUnderstanding
  diagnosis: SeoJourneyDiagnosis
  opportunities: SeoOpportunity[]
}

export interface SeoJourneyInput {
  businessId: string
  hostname: string | null
  verified: boolean
  reading: IntakeWebsiteReading | null
  websiteStageStatus?: IntakeStageStatus
  websiteError?: string | null
  assessment: BusinessAssessment | null
  assessmentAttemptedAt?: number | null
  auditStatus: "completed" | "failed" | null
  auditCreatedAt?: number | null
  report: SeoOptimizationReport | null
  analysis?: SeoAnalysisReport | null
  analysisRaw?: string | null
  analysisParseIssue?: string | null
  analysisModel?: string | null
  analytics: ProductSummary
  auditEnabled: boolean
  auditReady: boolean
}

function pct(rate: number): string {
  return `${Math.round(rate * 100)}%`
}

function pathOf(raw: string | undefined | null): string | null {
  if (!raw) return null
  try {
    const path = new URL(raw, "https://atai.invalid").pathname || "/"
    return path.length > 1 ? path.replace(/\/+$/, "") : path
  } catch {
    return null
  }
}

function counted(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : plural}`
}

function evidenceSources(input: SeoJourneyInput): SeoEvidenceSource[] {
  const reading = input.reading
  const pagesRead = reading?.pagesRead ?? reading?.pages.length ?? 0
  const report = input.report
  const search = report?.searchVisibility ?? null
  const analytics = input.analytics

  const websiteStatus: SeoEvidenceStatus =
    pagesRead > 0
      ? "completed"
      : input.websiteStageStatus === "processing"
        ? "running"
        : input.websiteStageStatus === "failed"
          ? "failed"
          : input.websiteStageStatus === "partially_completed"
            ? "partial"
            : "waiting"

  const technicalStatus: SeoEvidenceStatus = !input.auditEnabled
    ? "unavailable"
    : !input.auditReady
      ? "unavailable"
      : report
        ? "completed"
        : input.auditStatus === "failed"
          ? "failed"
          : "waiting"

  const searchStatus: SeoEvidenceStatus = !report
    ? "waiting"
    : search?.status === "observed"
      ? search.results.length > 0
        ? "completed"
        : "partial"
      : "unavailable"

  const analyticsStatus: SeoEvidenceStatus =
    analytics.sessions > 0 ? (analytics.sampled ? "partial" : "completed") : "unavailable"

  return [
    {
      id: "website",
      title: "Website reading",
      status: websiteStatus,
      summary:
        pagesRead > 0
          ? `${counted(pagesRead, "page")} read`
          : websiteStatus === "failed"
            ? "The site could not be read"
            : "No site reading yet",
      detail:
        pagesRead > 0
          ? `Atai read ${counted(pagesRead, "page")} from ${reading?.finalUrl ?? input.hostname ?? "the site"} and kept the titles, headings and content digest.`
          : input.websiteError ??
            "Read the verified site to give the co-founder current page evidence instead of relying on an old assessment.",
      ...(reading?.capturedAt ? { observedAt: reading.capturedAt } : {}),
    },
    {
      id: "technical",
      title: "Technical SEO crawl",
      status: technicalStatus,
      summary: !input.auditEnabled
        ? "Auditing is switched off"
        : !input.auditReady
          ? "Prove the domain first"
          : report
            ? `${counted(report.health.pagesCrawled, "page")} crawled`
            : input.auditStatus === "failed"
              ? "The last crawl failed"
              : "No completed crawl yet",
      detail: !input.auditEnabled
        ? "SEO visibility audits are disabled for this account. The other evidence sources still work."
        : !input.auditReady
          ? "The audit reads only an address you have proved you own. Finish the domain step, then run the crawl."
          : report
            ? "The crawl is complete. Its findings and the strict analysis are in Understand the Business."
            : "Run the bounded crawl against the address you proved. It charges the configured audit price and refunds a failed crawl.",
      ...(input.auditCreatedAt ? { observedAt: input.auditCreatedAt } : {}),
    },
    {
      id: "search",
      title: "Search sample",
      status: searchStatus,
      summary: !report
        ? "Available after the crawl"
        : search?.status === "observed"
          ? `${counted(search.results.length, "page")} in the sample`
          : "Sample unavailable",
      detail:
        search?.note ??
        "The search sample is what the built-in provider returned at that moment. It is not Search Console and it does not measure ranking position.",
      ...(search?.checkedAt ? { observedAt: search.checkedAt } : {}),
    },
    {
      id: "analytics",
      title: "Analytics evidence",
      status: analyticsStatus,
      summary:
        analytics.sessions > 0
          ? `${counted(analytics.sessions, "session")} · last ${analytics.windowDays} days`
          : "No recorded sessions yet",
      detail:
        analytics.sessions > 0
          ? `${counted(analytics.pageViews, "page view")} from ${counted(analytics.visitors, "visitor")}, ${counted(analytics.exitPages.reduce((total, page) => total + page.sessions, 0), "exit")} (${pct(analytics.exitPages.reduce((total, page) => total + page.sessions, 0) / analytics.sessions)} exit rate), with a ${pct(analytics.conversionRate)} visitor conversion rate.${analytics.sampled ? " This read is a sampled floor, not an exact total." : ""}`
          : "The snippet or SDK has not recorded a session in this window. The diagnosis will say what analytics cannot see.",
      ...(analytics.lastEventAt ? { observedAt: analytics.lastEventAt } : {}),
    },
  ]
}

function examinationSummary(input: SeoJourneyInput, sources: SeoEvidenceSource[]): SeoExaminationSummary {
  const pagesRead = input.reading?.pagesRead ?? input.reading?.pages.length ?? 0
  const report = input.report
  const completed = sources.filter((source) => source.status === "completed" || source.status === "partial").length
  const conversationEvidence = Boolean(input.assessment) || pagesRead > 0 || Boolean(report) || input.analytics.sessions > 0
  const partial = completed < sources.length
  return {
    pagesRead,
    pagesCrawled: report?.health.pagesCrawled ?? null,
    seoScore: report?.health.score ?? null,
    failedChecks: report?.health.fail ?? null,
    searchStatus: !report ? "not_run" : report.searchVisibility?.status === "observed" ? "observed" : "unavailable",
    analyticsWindowDays: input.analytics.windowDays,
    analyticsSessions: input.analytics.sessions,
    analyticsVisitors: input.analytics.visitors,
    analyticsPageViews: input.analytics.pageViews,
    analyticsExits: input.analytics.exitPages.reduce((total, page) => total + page.sessions, 0),
    analyticsExitRate:
      input.analytics.sessions > 0
        ? input.analytics.exitPages.reduce((total, page) => total + page.sessions, 0) / input.analytics.sessions
        : 0,
    analyticsReporting: input.analytics.sessions > 0,
    completedSources: completed,
    totalSources: sources.length,
    canContinue: conversationEvidence,
    partial,
    note: !conversationEvidence
      ? "No evidence has been collected yet. Read the site or complete the assessment before opening the next stage."
      : partial
        ? "Some evidence sources are unavailable. You can continue with what is verified here; the later stages disclose the gaps."
        : "The available evidence sources have completed. You can continue to understand the business.",
  }
}

function readingPageFor(reading: IntakeWebsiteReading | null, path: string): IntakeWebsiteReading["pages"][number] | undefined {
  return reading?.pages.find((page) => pathOf(page.url) === path)
}

function understanding(input: SeoJourneyInput): BusinessUnderstanding {
  const assessment = input.assessment
  const reading = input.reading
  const readingAt = reading?.capturedAt ?? null
  const assessmentAt = assessment?.generatedAt ?? null
  const assessmentAttemptedAt = input.assessmentAttemptedAt ?? null
  const pagesRead = reading?.pagesRead ?? reading?.pages.length ?? 0

  if (!assessment && pagesRead === 0) {
    return {
      available: false,
      freshness: "no_evidence",
      assessmentGeneratedAt: null,
      assessmentAttemptedAt: null,
      readingCapturedAt: readingAt,
      headline: "There is no business read yet",
      groups: [],
      strengths: [],
      challenges: [],
      opportunities: [],
      actionPlan: [],
      openQuestions: [],
      disclosure: [
        "No stored assessment and no current website reading are available. Atai cannot describe the business without inventing it.",
        "Read the site in Discover & Scan, then complete the business assessment before relying on this stage.",
      ],
    }
  }

  const freshness: UnderstandingFreshness = !assessment
    ? "no_assessment"
    : readingAt === null
      ? "no_reading"
      : readingAt > (assessmentAt ?? 0) + 60_000
        ? "needs_update"
        : "fresh"

  const confirmed: UnderstandingGroup = {
    id: "confirmed",
    title: "Confirmed by current evidence",
    description: "The fresh website reading still shows these pages and headings.",
    items: (reading?.pages ?? []).slice(0, 6).map((page) => ({
      title: page.title ?? page.url,
      detail: page.headings.slice(0, 3).join(" · ") || "No headings were captured for this page.",
      basis: "observed" as const,
      evidence: page.url,
    })),
  }

  const needsUpdate: UnderstandingGroup = {
    id: "needs_update",
    title: "Needs updating",
    description: "These parts of the stored assessment may no longer match the current site.",
    items:
      freshness === "needs_update"
        ? [
            {
              title: "The site was read after the assessment",
              detail: `The assessment was written ${new Date(assessmentAt ?? 0).toISOString()}, but the site was read again ${new Date(readingAt ?? 0).toISOString()}. Re-check any page-specific claim before acting on it.`,
              basis: "observed" as const,
            },
            {
              title: "The stored priorities need re-checking",
              detail: "The assessment was written before this reading. Review its priorities against the current pages before acting on them.",
              basis: "inferred" as const,
            },
          ]
        : [],
  }

  const noLongerSupported: UnderstandingGroup = {
    id: "no_longer_supported",
    title: "No longer supported by current evidence",
    description: "Nothing here is treated as a current fact.",
    items:
      freshness === "no_reading"
        ? [
            {
              title: "The assessment has no current website corroboration",
              detail: "The stored assessment remains historical evidence. Read the site before relying on its page-level claims.",
              basis: "inferred" as const,
            },
          ]
        : [],
  }

  const confirmation: UnderstandingGroup = {
    id: "requires_confirmation",
    title: "Requires founder confirmation",
    description: "The co-founder cannot verify these from the public site alone.",
    items: [
      ...(assessment?.openQuestions ?? []).map((question) => ({
        title: "Open question",
        detail: question,
        basis: "assumption" as const,
      })),
      ...(!assessment
        ? [
            {
              title: "Business description and target customer",
              detail: "No stored assessment exists. Confirm what the business sells and who it serves before the co-founder treats the website as the whole story.",
              basis: "assumption" as const,
            },
          ]
        : []),
    ],
  }

  const groups = [confirmed, needsUpdate, noLongerSupported, confirmation].filter(
    (group) => group.items.length > 0,
  )

  const syntheticStrengths: AssessmentFinding[] =
    assessment?.strengths?.length
      ? assessment.strengths
      : pagesRead > 0
        ? [
            {
              title: "A current website reading exists",
              detail: `Atai read ${counted(pagesRead, "page")} from the live site, so the business has current public evidence to work from.`,
              basis: "observed",
              evidence: reading?.finalUrl ?? input.hostname ?? "website reading",
            },
          ]
        : []

  return {
    available: true,
    freshness,
    assessmentGeneratedAt: assessmentAt,
    assessmentAttemptedAt,
    readingCapturedAt: readingAt,
    headline:
      freshness === "fresh"
        ? "The stored assessment still follows the current site evidence."
        : freshness === "needs_update"
          ? "The site has been read again since the assessment; some conclusions need a fresh review."
          : freshness === "no_assessment"
            ? "The site has been read, but no stored assessment exists yet."
            : "A stored assessment exists, but there is no current website reading to compare it with.",
    previousUnderstanding: assessment?.understanding,
    currentPosition: assessment?.currentPosition,
    groups,
    strengths: syntheticStrengths,
    challenges: assessment?.challenges ?? [],
    opportunities: [
      ...(assessment?.growthOpportunities ?? []),
      ...(assessment?.technicalOpportunities ?? []),
      ...(assessment?.marketingOpportunities ?? []),
    ],
    actionPlan: assessment?.actionPlan ?? [],
    openQuestions: assessment?.openQuestions ?? [],
    disclosure: [
      ...(assessment ? [] : ["No stored assessment exists. The understanding below is built only from the fresh website reading."]),
      ...(readingAt === null ? ["No current website reading exists. Historical assessment content is not presented as a fresh conclusion."] : []),
      ...(freshness === "needs_update"
        ? ["The stored assessment and the fresh reading disagree on time. The page flags this instead of silently rewriting history."]
        : []),
    ],
  }
}

function findingText(finding: SeoFinding): string {
  return `${finding.label}${finding.observed ? ` — ${finding.observed}` : ""}`
}

function diagnosisPage(page: SeoOptimizationPage, reading: IntakeWebsiteReading | null): SeoDiagnosisPage {
  const readingPage = readingPageFor(reading, page.path)
  const observed = [
    ...page.findings.map(findingText),
    ...(page.analytics.views > 0
      ? [
          `${counted(page.analytics.views, "view")} from ${counted(page.analytics.visitors, "visitor")}`,
          `${counted(page.analytics.exits, "exit")} (${pct(page.analytics.exitRate)} exit rate)`,
          `${pct(page.analytics.conversionRate)} conversion rate`,
        ]
      : ["No page-level analytics were recorded in this window."]),
    page.search === "seen"
      ? "The page appeared in the search sample."
      : page.search === "not_seen"
        ? "The page did not appear in the search sample; that is not an index-status check."
        : "The search sample did not provide a page-level answer.",
  ]
  return {
    path: page.path,
    url: page.url,
    title: readingPage?.title ?? null,
    priority: page.priority,
    search: page.search,
    views: page.analytics.views,
    visitors: page.analytics.visitors,
    exits: page.analytics.exits,
    exitRate: page.analytics.exitRate,
    conversionRate: page.analytics.conversionRate,
    findings: page.findings,
    observed,
    possibleExplanation: page.rootCause,
    needsInvestigation:
      "Treat this as a real problem until the fix is verified. Check the page again after the change.",
    fix: page.fix,
  }
}

function diagnosis(input: SeoJourneyInput): SeoJourneyDiagnosis {
  const report = input.report
  if (!report) {
    return {
      available: false,
      blockedReason:
        input.auditStatus === "failed"
          ? "The last crawl failed. Run it again in Discover & Scan; the safe reason and refund state are in the audit panel."
          : "Run the SEO crawl in Discover & Scan before Atai can diagnose the site.",
      biggestBottleneck: "",
      health: null,
      analytics: null,
      searchVisibility: null,
      pages: [],
      siteWideFindings: [],
      limitations: [],
    }
  }
  return {
    available: true,
    biggestBottleneck: report.biggestBottleneck,
    health: report.health,
    analytics: {
      visitors: input.analytics.visitors,
      exits: input.analytics.exitPages.reduce((total, page) => total + page.sessions, 0),
      exitRate:
        input.analytics.sessions > 0
          ? input.analytics.exitPages.reduce((total, page) => total + page.sessions, 0) / input.analytics.sessions
          : 0,
    },
    searchVisibility: report.searchVisibility,
    pages: report.pages.map((page) => diagnosisPage(page, input.reading)),
    siteWideFindings: report.siteWideFindings,
    limitations: report.limitations,
  }
}

function categoryFor(page: SeoOptimizationPage): SeoOpportunityCategory {
  if (page.path === "/") return "homepage_seo"
  const ids = new Set(page.findings.map((finding) => finding.id))
  if (ids.has("https")) return "technical_website"
  if (ids.has("internal_links") || ids.has("site_breadth") || page.search === "not_seen") return "search_visibility"
  if (ids.has("title") || ids.has("meta_description") || ids.has("headings") || ids.has("indexable_content") || ids.has("images")) {
    return "website_content"
  }
  if (page.analytics.views > 0 && (page.analytics.exitRate >= 0.5 || page.analytics.converters === 0)) {
    return "conversion"
  }
  return "page_seo"
}

function opportunityTitle(page: SeoOptimizationPage, category: SeoOpportunityCategory): string {
  if (category === "homepage_seo") return "Improve the homepage for search and conversion"
  if (category === "search_visibility") return `Make ${page.path} easier to discover`
  if (category === "conversion") return `Improve conversion on ${page.path}`
  if (category === "technical_website") return `Fix technical issues on ${page.path}`
  if (category === "website_content") return `Improve the content on ${page.path}`
  return `Improve ${page.path}`
}

function requiredInputFor(category: SeoOpportunityCategory): string {
  if (category === "technical_website") return "A developer or site editor who can apply the technical change."
  if (category === "website_content" || category === "homepage_seo") return "Approved copy and a way to publish it on the live site."
  if (category === "conversion") return "The page's current offer, next step and any constraints on changing it."
  if (category === "search_visibility") return "A way to add or change internal links and navigation."
  return "A decision on the change and access to the site to apply it."
}

function pageOpportunity(page: SeoOptimizationPage): SeoOpportunity {
  const category = categoryFor(page)
  const evidence = [
    ...page.findings.map((finding) => `Crawl: ${findingText(finding)}`),
    `Analytics: ${counted(page.analytics.views, "view")}, ${counted(page.analytics.visitors, "visitor")}, ${counted(page.analytics.exits, "exit")} (${pct(page.analytics.exitRate)} exit rate), ${pct(page.analytics.conversionRate)} conversion.`,
    page.search === "seen"
      ? "Search sample: the page appeared in the sample."
      : page.search === "not_seen"
        ? "Search sample: the page did not appear in the sample; this is not an index-status check."
        : "Search sample: no page-level answer.",
  ]
  return {
    id: `page:${page.path}`,
    title: opportunityTitle(page, category),
    category,
    priority: page.priority,
    discovered: page.findings.length
      ? `The crawl found ${page.findings.map((finding) => finding.label.toLowerCase()).join(", ")} on this page.`
      : "No page-specific crawl issue was observed; the opportunity comes from the visitor behaviour.",
    evidence,
    whyItMatters:
      page.analytics.views > 0
        ? `${counted(page.analytics.views, "view")} and ${counted(page.analytics.exits, "exit")} make this a measurable page to improve. ${page.analytics.exitRate >= 0.5 ? "More than half of the sessions that reached it ended there." : "The page has enough traffic to compare a change against the next window."}`
        : "The crawl still found a page-level issue, even though no analytics events have been recorded for it yet.",
    whatToImprove: page.fix,
    pages: [page.path],
    canAtaiExecute: false,
    executionNote:
      "Atai cannot edit the live site from this workspace. It can prepare the copy or a plan; you or your site team apply the change.",
    requiredInput: requiredInputFor(category),
    scope: "page",
    pagePath: page.path,
  }
}

function siteWideOpportunity(finding: SeoFinding): SeoOpportunity {
  const pages = (finding.affectedUrls ?? [])
    .map((url) => pathOf(url))
    .filter((path): path is string => Boolean(path))
  return {
    id: `site:${finding.id}`,
    title: `Fix ${finding.label.toLowerCase()} across the site`,
    category: "site_wide_growth",
    priority: "high",
    discovered: `${finding.label}${finding.observed ? `: ${finding.observed}` : ""}`,
    evidence: [findingText(finding), `Affects ${pages.length > 0 ? pages.join(", ") : "multiple pages"}.`],
    whyItMatters: "A site-wide finding can limit every page, so fixing it once can improve more than one page.",
    whatToImprove: finding.note ?? "Fix the site-wide issue and re-run the crawl to verify it.",
    pages,
    canAtaiExecute: false,
    executionNote:
      "Atai cannot edit the live site from this workspace. It can prepare a coordinated plan; you or your site team apply it.",
    requiredInput: "A developer or site editor who can apply the change across the affected pages.",
    scope: "site",
  }
}

function opportunities(input: SeoJourneyInput): SeoOpportunity[] {
  const report = input.report
  if (!report) return []
  const pageItems = report.pages.map(pageOpportunity)
  const siteItems = report.siteWideFindings.map((finding) => siteWideOpportunity(finding))
  const rank = { high: 0, medium: 1, low: 2 }
  return [...pageItems, ...siteItems]
    .sort((a, b) => rank[a.priority] - rank[b.priority] || b.evidence.length - a.evidence.length)
    .slice(0, 12)
}

function stageSummary(
  id: SeoJourneyStageId,
  input: SeoJourneyInput,
  summary: SeoExaminationSummary,
  diagnosisView: SeoJourneyDiagnosis,
  opportunityItems: SeoOpportunity[],
): string {
  if (id === "discover") {
    return `${counted(summary.pagesRead, "page")} read · ${summary.pagesCrawled === null ? "no crawl" : `${counted(summary.pagesCrawled, "page")} crawled`} · ${summary.completedSources} of ${summary.totalSources} sources ready`
  }
  if (id === "understand") {
    if (input.analysis) {
      return `AI report · ${summary.seoScore === null ? "score not available" : `score ${summary.seoScore}/100`} · ${counted(input.analysis.issues.length, "issue")}`
    }
    return input.analysisRaw ? "Raw AI report · shown as received" : "Waiting for the AI report"
  }
  if (id === "diagnose") {
    return diagnosisView.available
      ? `${counted(diagnosisView.pages.length, "page")} diagnosed · ${counted(diagnosisView.siteWideFindings.length, "site-wide finding")}`
      : "Waiting for the crawl"
  }
  if (id === "opportunities") {
    return opportunityItems.length > 0
      ? `${counted(opportunityItems.length, "evidence-backed opportunity", "evidence-backed opportunities")}`
      : "No opportunities supported by evidence yet"
  }
  return opportunityItems.length > 0
    ? "Ask the co-founder for a page or site plan"
    : "Waiting for opportunities"
}

function stages(
  input: SeoJourneyInput,
  summary: SeoExaminationSummary,
  diagnosisView: SeoJourneyDiagnosis,
  opportunityItems: SeoOpportunity[],
): SeoJourneyStage[] {
  const understandAvailable = Boolean(input.analysis || input.analysisRaw)
  const diagnoseAvailable = diagnosisView.available
  const opportunitiesAvailable = opportunityItems.length > 0
  const availability: Record<SeoJourneyStageId, { available: boolean; blockedReason?: string }> = {
    discover: { available: true },
    understand: understandAvailable
      ? { available: true }
      : { available: false, blockedReason: "Run the deep audit so Atai can write the AI report." },
    diagnose: diagnoseAvailable
      ? { available: true }
      : { available: false, blockedReason: diagnosisView.blockedReason ?? "Run the SEO crawl first." },
    opportunities: opportunitiesAvailable
      ? { available: true }
      : { available: false, blockedReason: "No opportunities are supported by the current evidence yet." },
    suggestions: opportunitiesAvailable
      ? { available: true }
      : { available: false, blockedReason: "The suggestion workspace opens after the audit produces evidence-backed opportunities." },
  }
  return SEO_JOURNEY_STAGES.map((stage) => ({
    ...stage,
    ...availability[stage.id],
    summary: stageSummary(stage.id, input, summary, diagnosisView, opportunityItems),
  }))
}

export function buildSeoJourney(input: SeoJourneyInput): SeoJourneyView {
  const sources = evidenceSources(input)
  const summary = examinationSummary(input, sources)
  const understandingView = understanding(input)
  const diagnosisView = diagnosis(input)
  const opportunityItems = opportunities(input)
  return {
    businessId: input.businessId,
    analysis: input.analysis ?? null,
    analysisRaw: input.analysisRaw ?? null,
    analysisParseIssue: input.analysisParseIssue ?? null,
    analysisModel: input.analysisModel ?? null,
    hostname: input.hostname,
    verified: input.verified,
    stages: stages(input, summary, diagnosisView, opportunityItems),
    evidence: { sources, summary },
    understanding: understandingView,
    diagnosis: diagnosisView,
    opportunities: opportunityItems,
  }
}
