/**
 * The SEO & optimization report for a connected business.
 *
 * It joins three things the founder already has inside Atai:
 *   - the deterministic on-page crawl findings,
 *   - the built-in search-provider sample,
 *   - the project's own product analytics.
 *
 * The report is deterministic and every number is copied from those sources.
 * It never claims a search ranking, and an empty search sample is never read as
 * "not indexed". The AI co-founder is reached through the prompt buttons; this
 * module only prepares the evidence it needs.
 */

import type { ProductPageDiagnostic } from "@/lib/analytics/product/page-diagnostics"
import type { ProductSummary } from "@/lib/analytics/product/summary"
import type { SeoFinding, SeoRecommendation, SeoSearchVisibility } from "@/lib/types/db"

export interface SeoReportAudit {
  url: string
  status: "completed" | "failed"
  auditScore?: { value: number | null } | null
  score: { pass: number; fail: number; notObserved: number }
  findings: SeoFinding[]
  recommendations?: SeoRecommendation[]
  searchVisibility?: SeoSearchVisibility | null
  pagesCrawled: number
  createdAt: number
}

export type SeoPageSearchState = "seen" | "not_seen" | "unknown"
export type SeoPagePriority = "high" | "medium" | "low"

export interface SeoOptimizationPage {
  path: string
  url: string
  analytics: ProductPageDiagnostic
  findings: SeoFinding[]
  search: SeoPageSearchState
  rootCause: string
  fix: string
  priority: SeoPagePriority
  prompt: string
}

export interface SeoOptimizationReport {
  generatedAt: number
  auditUrl: string
  auditAt: number
  health: {
    score: number | null
    pass: number
    fail: number
    notObserved: number
    pagesCrawled: number
    sessions: number
    pageViews: number
    conversionRate: number
    sampled: boolean
    windowDays: number
    revenueMinor?: number
    currency?: string
  }
  biggestBottleneck: string
  pages: SeoOptimizationPage[]
  siteWideFindings: SeoFinding[]
  searchVisibility: SeoSearchVisibility | null
  overallPrompt: string
  limitations: string[]
}

const FIX_BY_FINDING: Record<string, string> = {
  title: "Rewrite the page title so it names the page and its main benefit in roughly 60 characters or fewer.",
  meta_description:
    "Write a one-sentence description of what this page offers, so the search result explains the page before someone clicks.",
  indexable_content:
    "Add the readable content a visitor needs to understand the offer: a clear headline, the outcome, proof and the next step.",
  https: "Serve the page over HTTPS so browsers do not warn visitors that the connection is not secure.",
  duplicate_titles: "Give this page a title that is different from every other page on the site.",
  duplicate_descriptions:
    "Give this page a meta description that describes this page specifically, not a copy of another page.",
  headings:
    "Use one clear H1 for the page's main promise and H2s for the sections a visitor needs to scan.",
  internal_links:
    "Link to this page from a relevant page visitors already reach, so both people and crawlers can find it.",
  site_breadth:
    "Make the important pages reachable from navigation or internal links; a one-page crawl gives search engines little to read.",
  images: "Review the images on this page and add descriptive alt text manually where the image carries meaning.",
}

const PAGE_FINDING_IDS = new Set(Object.keys(FIX_BY_FINDING))

function pathOf(raw: string | undefined | null): string | null {
  if (!raw) return null
  try {
    const path = new URL(raw, "https://atai.invalid").pathname || "/"
    return path.length > 1 ? path.replace(/\/+$/, "") : path
  } catch {
    return null
  }
}

function absoluteUrl(base: string, path: string): string {
  try {
    return new URL(path, base).toString()
  } catch {
    return base
  }
}

function pct(rate: number): string {
  return `${Math.round(rate * 100)}%`
}

function samePage(pageUrl: string, pagePath: string): boolean {
  return pathOf(pageUrl) === pagePath
}

function findingsForPage(findings: SeoFinding[], path: string): SeoFinding[] {
  return findings.filter((finding) => {
    if (finding.status !== "fail") return false
    if (!finding.affectedUrls?.length) return false
    return finding.affectedUrls.some((url) => pathOf(url) === path)
  })
}

function searchStateFor(
  search: SeoSearchVisibility | null | undefined,
  path: string,
): SeoPageSearchState {
  if (!search || search.status !== "observed") return "unknown"
  return search.results.some((result) => pathOf(result.url) === path) ? "seen" : "not_seen"
}

function analyticsSentence(page: ProductPageDiagnostic, windowDays: number): string {
  if (page.views === 0 && page.sessions === 0) {
    return `No analytics events were recorded for this page in the last ${windowDays} days, so Atai cannot describe its traffic from its own data yet.`
  }
  const parts = [
    `${page.views} page view${page.views === 1 ? "" : "s"} from ${page.visitors} visitor${page.visitors === 1 ? "" : "s"}`,
    `${page.exits} session${page.exits === 1 ? "" : "s"} ended here (${pct(page.exitRate)} exit rate)`,
  ]
  if (page.converters > 0) {
    parts.push(`${page.converters} of ${page.visitors} visitors converted (${pct(page.conversionRate)})`)
  } else {
    parts.push("no recorded conversion followed a visit to this page")
  }
  return `In the last ${windowDays} days this page had ${parts.join("; ")}.`
}

function rootCauseFor(
  page: ProductPageDiagnostic,
  findings: SeoFinding[],
  siteWide: SeoFinding[],
  search: SeoPageSearchState,
  windowDays: number,
): string {
  const analytics = analyticsSentence(page, windowDays)
  const labels = findings.map((finding) => finding.label.toLowerCase())
  const searchClause =
    search === "not_seen"
      ? " It did not appear in the built-in search sample, so it may be hard to discover yet; that sample is not an index-status check."
      : search === "seen"
        ? " It did appear in the built-in search sample."
        : ""
  if (labels.length > 0) {
    return `${analytics} The crawl also found ${labels.join(", ")} on this page, so the page is not giving search engines and visitors a clear, complete description of what it offers.${searchClause}`
  }
  if (search === "not_seen") {
    return `${analytics} This page did not appear in the built-in search sample, so it may be hard to discover yet. That sample is not an index-status check, so treat it as a prompt to verify the page is linked and crawlable.`
  }
  if (siteWide.length > 0) {
    return `${analytics} No page-specific crawl issue was observed, but site-wide issues (${siteWide
      .map((finding) => finding.label.toLowerCase())
      .join(", ")}) can still affect every page.`
  }
  return `${analytics} No crawl issue was observed on this page, so the gap is more likely the promise, the audience or the next step than a technical SEO fault.`
}

function fixFor(
  findings: SeoFinding[],
  recommendations: SeoRecommendation[],
  pageUrl: string,
): string {
  const matching = recommendations.find(
    (recommendation) => recommendation.pageUrl && samePage(recommendation.pageUrl, pathOf(pageUrl) ?? ""),
  )
  const byFinding = recommendations.find((recommendation) =>
    recommendation.findingIds.some((id) => findings.some((finding) => finding.id === id)),
  )
  const recommendation = matching ?? byFinding
  if (recommendation) return `${recommendation.action} ${recommendation.whyItMatters}`.trim()
  for (const finding of findings) {
    if (FIX_BY_FINDING[finding.id]) return FIX_BY_FINDING[finding.id]
    if (finding.note) return finding.note
  }
  return "Compare this page's headline and next step with the traffic source that reaches it, then change one thing and compare the next window."
}

function priorityFor(page: ProductPageDiagnostic, findings: SeoFinding[], search: SeoPageSearchState): SeoPagePriority {
  let score = findings.length * 2
  if (page.views >= 10) score += 2
  if (page.exitRate >= 0.5) score += 2
  if (page.views > 0 && page.converters === 0) score += 1
  if (search === "not_seen") score += 1
  if (score >= 5) return "high"
  if (score >= 3) return "medium"
  return "low"
}

function pagePrompt(page: SeoOptimizationPage, windowDays: number, searchVisibility: SeoSearchVisibility | null): string {
  const findingText =
    page.findings.length > 0
      ? page.findings.map((finding) => `${finding.label}${finding.observed ? ` (${finding.observed})` : ""}`).join("; ")
      : "none observed on this page"
  const searchText =
    page.search === "seen"
      ? "the page appeared in the built-in search sample"
      : page.search === "not_seen"
        ? "the page did not appear in the built-in search sample (not an index-status check)"
        : searchVisibility?.status === "unavailable"
          ? "the search sample was unavailable"
          : "no search sample was taken"
  return [
    `Help me improve ${page.url}.`,
    `In the last ${windowDays} days it had ${page.analytics.views} page views, ${page.analytics.visitors} visitors, ${page.analytics.exits} exits (${pct(page.analytics.exitRate)} exit rate), and ${page.analytics.converters} converters (${pct(page.analytics.conversionRate)} conversion rate).`,
    `Search visibility: ${searchText}.`,
    `Crawl findings: ${findingText}.`,
    "Explain in plain language why this page is underperforming and give me a prioritized, step-by-step fix. Use only the numbers and findings above; if a check is not listed, say it was not observed instead of inventing it. Do not invent rankings, traffic, or conversions.",
  ].join(" ")
}

function overallPrompt(
  audit: SeoReportAudit,
  summary: ProductSummary,
  pages: SeoOptimizationPage[],
  siteWide: SeoFinding[],
): string {
  const score = audit.auditScore?.value
  const pageLines = pages
    .slice(0, 5)
    .map(
      (page) =>
        `${page.path}: ${page.analytics.views} views, ${page.analytics.visitors} visitors, ${page.analytics.exits} exits, ${pct(page.analytics.conversionRate)} conversion; findings: ${
          page.findings.map((finding) => finding.label).join(", ") || "none page-specific"
        }`,
    )
    .join(" | ")
  const findingLines = audit.findings
    .filter((finding) => finding.status === "fail")
    .slice(0, 8)
    .map((finding) => `${finding.label}${finding.observed ? ` (${finding.observed})` : ""}`)
    .join("; ")
  const search = audit.searchVisibility
  const searchText =
    search?.status === "observed"
      ? `${search.results.length} page${search.results.length === 1 ? "" : "s"} in the built-in search sample for ${search.query}`
      : "search sample unavailable"
  return [
    `Act as my SEO and conversion co-founder for ${audit.url}.`,
    `Atai audit: score ${score ?? "not available"}/100, ${audit.score.pass} passed, ${audit.score.fail} to improve, ${audit.pagesCrawled} pages crawled.`,
    `Native analytics for the last ${summary.windowDays} days: ${summary.sessions} sessions, ${summary.pageViews} page views, ${summary.visitors} visitors, ${pct(summary.conversionRate)} visitor conversion${summary.sampled ? " (sampled floor)" : ""}.`,
    `Search visibility: ${searchText}.`,
    `Site-wide findings: ${findingLines || "none observed"}.`,
    `Pages: ${pageLines || "no page analytics recorded yet"}.`,
    `Site-wide issues: ${siteWide.map((finding) => finding.label).join(", ") || "none"}.`,
    "Give me the smallest set of changes that will most improve visibility and conversion, ordered by impact. Tie each change to the page analytics above. Where Atai did not measure Core Web Vitals, mobile usability, redirect chains, HTTP status or structured data, tell me what to check manually instead of guessing. Do not invent rankings, traffic, or conversions, and do not promise a ranking outcome.",
  ].join(" ")
}

export function buildSeoOptimizationReport(input: {
  audit: SeoReportAudit | null
  summary: ProductSummary
  pages: ProductPageDiagnostic[]
}): SeoOptimizationReport | null {
  const { audit, summary } = input
  if (!audit || audit.status !== "completed") return null

  const searchVisibility = audit.searchVisibility ?? null
  const siteWide = audit.findings.filter(
    (finding) => finding.status === "fail" && (!finding.affectedUrls || finding.affectedUrls.length === 0),
  )
  const recommendations = audit.recommendations ?? []
  const analyticsPaths = new Set(input.pages.map((page) => page.path))

  const candidatePaths = new Set<string>(analyticsPaths)
  for (const finding of audit.findings) {
    if (finding.status !== "fail") continue
    for (const url of finding.affectedUrls ?? []) {
      const path = pathOf(url)
      if (path && PAGE_FINDING_IDS.has(finding.id)) candidatePaths.add(path)
    }
  }

  const pages: SeoOptimizationPage[] = [...candidatePaths].map((path) => {
    const analytics =
      input.pages.find((page) => page.path === path) ??
      ({
        path,
        views: 0,
        sessions: 0,
        visitors: 0,
        exits: 0,
        exitRate: 0,
        clicks: 0,
        deadClicks: 0,
        rageClicks: 0,
        conversions: 0,
        converters: 0,
        conversionRate: 0,
      } satisfies ProductPageDiagnostic)
    const findings = findingsForPage(audit.findings, path)
    const search = searchStateFor(searchVisibility, path)
    const pageUrl = absoluteUrl(audit.url, path)
    const page: SeoOptimizationPage = {
      path,
      url: pageUrl,
      analytics,
      findings,
      search,
      rootCause: rootCauseFor(analytics, findings, siteWide, search, summary.windowDays),
      fix: fixFor(findings, recommendations, pageUrl),
      priority: priorityFor(analytics, findings, search),
      prompt: "",
    }
    page.prompt = pagePrompt(page, summary.windowDays, searchVisibility)
    return page
  })

  pages.sort((a, b) => {
    const rank = { high: 0, medium: 1, low: 2 }
    return rank[a.priority] - rank[b.priority] || b.analytics.views - a.analytics.views || a.path.localeCompare(b.path)
  })
  const boundedPages = pages.slice(0, 8)
  const top = boundedPages[0]

  const biggestBottleneck = top
    ? top.analytics.views === 0
      ? `${top.path} is the first page to fix: the crawl found ${top.findings
          .map((finding) => finding.label.toLowerCase())
          .join(", ") || "an issue"}, but no analytics events have been recorded for it yet.`
      : top.findings.length > 0
        ? `${top.path} is the first page to fix: ${top.analytics.views} views, ${top.analytics.exits} exits and ${pct(
            top.analytics.exitRate,
          )} exit rate, with ${top.findings.map((finding) => finding.label.toLowerCase()).join(", ")} on the page.`
        : `${top.path} is the first page to inspect: ${top.analytics.views} views, ${top.analytics.exits} exits and ${pct(
            top.analytics.exitRate,
          )} exit rate. No page-specific crawl issue was observed, so start with the promise and the next step.`
    : "No page-level analytics have been recorded yet, so run the crawl and open the site with the snippet before choosing a page to fix."

  const report: SeoOptimizationReport = {
    generatedAt: Date.now(),
    auditUrl: audit.url,
    auditAt: audit.createdAt,
    health: {
      score: audit.auditScore?.value ?? null,
      pass: audit.score.pass,
      fail: audit.score.fail,
      notObserved: audit.score.notObserved,
      pagesCrawled: audit.pagesCrawled,
      sessions: summary.sessions,
      pageViews: summary.pageViews,
      conversionRate: summary.conversionRate,
      sampled: summary.sampled,
      windowDays: summary.windowDays,
      ...(summary.revenue.totalMinor !== undefined && summary.revenue.currency
        ? { revenueMinor: summary.revenue.totalMinor, currency: summary.revenue.currency }
        : {}),
    },
    biggestBottleneck,
    pages: boundedPages,
    siteWideFindings: siteWide,
    searchVisibility,
    overallPrompt: "",
    limitations: [
      "The SEO score is Atai's internal assessment of on-page checks, not a Google ranking, traffic or visibility metric.",
      "The search sample is what the built-in search provider returned at that moment. It is not Google Search Console and it does not measure ranking position.",
      "Analytics numbers are the project's own recorded events. When the read is sampled, they are a floor rather than an exact total.",
      "A crawl can only judge what it could observe; canonical tags, robots.txt and index status are not treated as failures when Atai cannot see them.",
      "Core Web Vitals (LCP, INP, CLS), mobile tap-target sizing, redirect chains, HTTP status codes and structured-data markup are not measured by the current crawl. They are not reported as passes; ask the co-founder to turn them into a manual check.",
    ],
  }
  report.overallPrompt = overallPrompt(audit, summary, boundedPages, siteWide)
  return report
}
