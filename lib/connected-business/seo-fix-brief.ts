import type { BusinessAssessment, IntakeWebsiteReading } from "@/lib/types/business-intake"
import type {
  SeoAnalysisReport,
  SeoAuditScore,
  SeoFinding,
  SeoSearchVisibility,
} from "@/lib/types/db"
import type { SeoJourneyView } from "@/lib/connected-business/seo-journey"

/**
 * A downloadable brief for an AI coding agent. It is deliberately long: the
 * agent needs the observed evidence, the AI report and the implementation
 * rules in one file. Every number came from the audit or product analytics.
 */
export interface SeoBriefAudit {
  url: string
  status: "completed" | "failed"
  score: { pass: number; fail: number; notObserved: number }
  auditScore?: SeoAuditScore | null
  pagesCrawled: number
  findings: SeoFinding[]
  searchVisibility?: SeoSearchVisibility | null
  analysisRaw?: string | null
  analysisParseIssue?: string | null
  createdAt: number
}

export interface SeoBriefRunMeta {
  /** Domain proof state, when the page knows it. */
  verified?: boolean
  pagesRead?: number
  assessmentAt?: number | null
  /** What the full process costs in Atai credits. */
  costCredits?: number | null
  score?: number | null
  analyticsSessions?: number
  windowDays?: number
}

/** One SEO Specialist file, exactly as the Suggestions step lists it. */
export interface SeoBriefSuggestionFile {
  id: string
  title: string
  scope: "page" | "site" | "focus" | "custom"
  pagePath?: string | null
  focus?: string | null
  status: string
  createdAt?: number | null
  content?: string | null
  error?: string | null
}

export interface SeoBriefInput {
  businessName: string
  siteUrl: string
  journey: SeoJourneyView
  reading: IntakeWebsiteReading | null
  assessment: BusinessAssessment | null
  audit: SeoBriefAudit | null
  generatedAt?: number
  /** Run-level numbers the page shows in its header. Derived when absent. */
  run?: SeoBriefRunMeta | null
  /** Stage 05 files. Loaded on demand by the export buttons. */
  suggestions?: SeoBriefSuggestionFile[] | null
  /** Why the files could not be included, when the load failed. */
  suggestionsNote?: string | null
}

const MAX_EXCERPT_CHARS = 1_400
const MAX_DIGEST_CHARS = 8_000

function text(value: string | null | undefined, fallback = "—"): string {
  const cleaned = (value ?? "").replace(/\s+/g, " ").trim()
  return cleaned || fallback
}

function truncate(value: string, max: number): string {
  return value.length <= max ? value : `${value.slice(0, max - 1)}…`
}

function cell(value: unknown): string {
  return text(String(value ?? "").replace(/\|/g, "\\|"), "—")
}

function table(headers: string[], rows: Array<Array<unknown>>): string {
  if (rows.length === 0) return "_No rows were recorded._"
  return [
    `| ${headers.map(cell).join(" | ")} |`,
    `| ${headers.map(() => "---").join(" | ")} |`,
    ...rows.map((row) => `| ${row.map(cell).join(" | ")} |`),
  ].join("\n")
}

function bullets(items: string[], empty = "_None recorded._"): string {
  return items.length ? items.map((item) => `- ${item}`).join("\n") : empty
}

function numbered(items: string[], empty = "_None recorded._"): string {
  return items.length ? items.map((item, index) => `${index + 1}. ${item}`).join("\n") : empty
}

function date(ms: number | null | undefined): string {
  if (!ms) return "—"
  return new Date(ms).toISOString().replace("T", " ").replace(/\.\d{3}Z$/, " UTC")
}

function pct(value: number | null | undefined): string {
  if (typeof value !== "number" || Number.isNaN(value)) return "—"
  return `${Math.round(value * 100)}%`
}

function findingLine(finding: SeoFinding): string {
  const bits = [`${finding.label} (${finding.id})`, finding.status]
  if (finding.severity) bits.push(finding.severity)
  if (finding.observed) bits.push(`observed: ${finding.observed}`)
  if (finding.note) bits.push(`note: ${finding.note}`)
  return bits.join(" · ")
}

function findingPages(finding: SeoFinding): string {
  return finding.affectedUrls?.length ? finding.affectedUrls.join(", ") : "site-wide"
}

export function seoFixBriefFilename(hostname: string | null | undefined, generatedAt = Date.now()): string {
  let rawHost = hostname ?? "site"
  try {
    rawHost = new URL(rawHost).hostname
  } catch {
    // A plain hostname is already what we need.
  }
  const safeHost =
    rawHost
      .toLowerCase()
      .replace(/[^a-z0-9.-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "site"
  const day = new Date(generatedAt).toISOString().slice(0, 10)
  return `seo-fix-brief-${safeHost}-${day}.md`
}

const FIX_BY_FINDING: Record<string, string> = {
  title:
    "Give every public page a unique, descriptive `<title>` of roughly 50–60 characters. Put the page's subject and main benefit first; do not repeat the brand on every page.",
  duplicate_titles:
    "Make every public page title unique. If two pages share a title, rewrite one to describe its distinct subject and search intent.",
  meta_description:
    "Add a unique meta description of roughly 140–160 characters that states what the page offers and the next step. It is a click prompt, not a ranking field.",
  duplicate_descriptions:
    "Write a page-specific meta description for each public page. Do not reuse one description across the site.",
  headings:
    "Use one `<h1>` that names the page's main promise, then `<h2>`/`<h3>` sections in a logical order. Do not use headings only for visual size.",
  indexable_content:
    "Render the page's core content in the initial HTML, not only after client JavaScript. Include a clear headline, the offer, proof and the next step.",
  https:
    "Serve every public page over HTTPS and redirect HTTP to HTTPS with a 301. Enable HSTS only after the HTTPS redirect is verified.",
  canonical:
    "Add an absolute self-referencing `<link rel=\"canonical\">` to every public page. Canonicals must point to the preferred public URL, never to a private, staging or redirecting URL.",
  robots:
    "Publish a valid `/robots.txt` that allows public pages, blocks only private or duplicate paths, and points to the sitemap. Do not block CSS, JavaScript or images that Google needs to render the page.",
  sitemap:
    "Publish `/sitemap.xml` (or a sitemap index) containing every canonical public URL that should be indexed. Exclude redirects, 404s, private pages and `noindex` pages.",
  site_breadth:
    "Make the important public pages reachable through navigation or internal links. A crawl that reaches one page is not enough to assess or index the site.",
  internal_links:
    "Link to this page from a relevant page visitors already reach. Use descriptive anchor text in a real `<a href=\"...\">` tag.",
  images:
    "Add descriptive alt text to images that carry meaning, define explicit width and height, and serve modern formats (WebP or AVIF) with lazy loading below the fold.",
  search_visibility:
    "Check indexability end to end: the page returns 200, is not `noindex`, is allowed by robots.txt, appears in the sitemap, has a self-referencing canonical, and can be fetched without JavaScript. Then re-run the site-restricted search sample.",
  structured_data:
    "Add JSON-LD for the entities the page actually shows (Organization/WebSite, BreadcrumbList, Article, Product/Offer, FAQPage, HowTo, LocalBusiness, Course or Service). Never mark up content that is not visible.",
  hreflang:
    "If the site serves multiple languages or regions, add reciprocal `hreflang` links and a canonical for each language version. Do not add hreflang for a single-language site.",
  not_found:
    "Return a real HTTP 404 for missing pages and a 301 for moved pages. Do not return a 200 page that says \"not found\".",
  llms_txt:
    "Add an optional `/llms.txt` Markdown map of the site's most important pages and documentation. It supplements robots.txt and the sitemap; it does not replace them.",
}

const BASELINE_TASKS: Array<{
  title: string
  why: string
  action: string
  acceptance: string
  verify: string
}> = [
  {
    title: "Verify server-rendered HTML for every public route",
    why: "Search crawlers and AI crawlers must see the content without executing a heavy client bundle.",
    action:
      "Fetch each public URL with JavaScript disabled and with a Googlebot user agent. If the main content is missing, move it into a server component, static generation or another server-rendered path.",
    acceptance: "The initial HTML contains the page's title, H1 and main body copy.",
    verify: "`curl -sL -A 'Googlebot' <url> | grep -i '<h1'` and compare with the browser view.",
  },
  {
    title: "Fix titles, descriptions, H1s and canonicals",
    why: "These are the smallest, highest-leverage signals a page gives search engines and AI answer engines.",
    action:
      "For every public route, set a unique title, unique description, exactly one H1, and an absolute self-referencing canonical. Add Open Graph tags for sharing.",
    acceptance: "No public page shares a title or description with another page; every page has one H1 and one canonical.",
    verify: "Crawl the sitemap and assert those fields in a script or the Rich Results Test.",
  },
  {
    title: "Publish and reference sitemap.xml",
    why: "The sitemap is how crawlers discover the public URL set without guessing.",
    action:
      "Generate the sitemap from the same route/data source as the site. Include only canonical, indexable, 200-status URLs. Add `Sitemap: <absolute URL>` to robots.txt.",
    acceptance: "Every public canonical page appears once; no private, redirecting or 404 URL appears.",
    verify: "Fetch `/sitemap.xml`, check status 200 and spot-check entries against the live pages.",
  },
  {
    title: "Configure robots.txt and an explicit AI-bot policy",
    why: "robots.txt controls crawl access, and AI crawler rules decide whether the brand can be cited in AI answers.",
    action:
      "Allow public content, disallow private areas, reference the sitemap, and make a deliberate allow/disallow decision for GPTBot, ClaudeBot, PerplexityBot, Google-Extended, CCBot and Bingbot. Do not block Googlebot. Document the decision in the change log.",
    acceptance: "robots.txt returns 200, references the sitemap, and does not block the public pages or their assets.",
    verify: "Fetch `/robots.txt`; test a public and a private URL with a robots tester.",
  },
  {
    title: "Add llms.txt as a clean map for AI systems",
    why: "AI tools benefit from a short, Markdown-formatted index of the site's authoritative pages and documentation.",
    action:
      "Create `/llms.txt` with the site name, a one-paragraph summary, and linked sections for the most important pages, docs and contact information. Keep it factual and current. Do not put secrets or private URLs in it.",
    acceptance: "`/llms.txt` returns 200 as text/plain or text/markdown and links only to public, canonical pages.",
    verify: "Fetch the file and click every link; confirm the pages return 200.",
  },
  {
    title: "Add JSON-LD that matches visible content",
    why: "Structured data makes entities, products, answers and breadcrumbs machine-readable.",
    action:
      "Add Organization and WebSite on the homepage, BreadcrumbList on inner pages, and the most specific type for the page (Article, Product/Offer, FAQPage, HowTo, LocalBusiness, Course or Service). Use only facts visible on the page.",
    acceptance: "JSON-LD validates without errors and every marked-up fact is visible to a reader.",
    verify: "Google Rich Results Test and Schema Markup Validator.",
  },
  {
    title: "Meet the Core Web Vitals budget",
    why: "Performance is a real ranking input and a conversion input.",
    action:
      "Target LCP under 2.5s, INP under 200ms and CLS under 0.1. Preload the hero image, set explicit dimensions, use WebP/AVIF, lazy-load below-the-fold media, split heavy JavaScript and cache static assets.",
    acceptance: "Field or lab measurements meet the targets on mobile.",
    verify: "Lighthouse mobile run and PageSpeed Insights; record before/after numbers.",
  },
  {
    title: "Strengthen architecture, internal links and trust pages",
    why: "Crawlers need a shallow, linked path to every important page; readers and AI systems need verifiable trust signals.",
    action:
      "Reach every important page within three clicks, use semantic HTML (`header`, `nav`, `main`, `article`, `footer`), use real `<a href>` links, add breadcrumbs, and make About, Contact, Privacy, Terms and refund pages crawlable. Add author bios and credentials where expertise is claimed.",
    acceptance: "No important page is orphaned; trust pages return 200 and are linked from the footer or navigation.",
    verify: "Crawl the site and inspect the link graph; check every trust page manually.",
  },
  {
    title: "Instrument the outcome before re-running the audit",
    why: "A fix without a measurement is only a guess.",
    action:
      "Confirm analytics events for the actions the site cares about (sign-up, purchase, lead, checkout start, contact). Verify the browser key is installed and events arrive in the product analytics view.",
    acceptance: "A test event appears in analytics with the expected path and name.",
    verify: "Send a test event and read it back in Atai's product analytics.",
  },
]

interface BriefTask {
  title: string
  why: string
  action: string
  acceptance: string
  verify: string
  evidence?: string
  pages?: string[]
  findingIds?: string[]
}

function buildTasks(input: SeoBriefInput): BriefTask[] {
  const tasks: BriefTask[] = []
  const analysis = input.journey.analysis
  const covered = new Set<string>()

  analysis?.issues.forEach((issue) => {
    issue.findingIds.forEach((id) => covered.add(id))
    tasks.push({
      title: issue.title,
      why: issue.whyItMatters,
      action: issue.action,
      acceptance: `The re-crawl no longer reports this issue, and the related checks (${issue.findingIds.join(", ") || "the cited finding"}) are passing or explicitly explained.`,
      verify: "Run the SEO audit again and compare the finding status and the affected page.",
      evidence: issue.evidence,
      pages: issue.pages,
      findingIds: issue.findingIds,
    })
  })

  const findings = input.audit?.findings ?? input.journey.diagnosis.siteWideFindings
  for (const finding of findings) {
    if (finding.status === "pass" || covered.has(finding.id)) continue
    tasks.push({
      title: `Fix: ${finding.label}`,
      why:
        finding.status === "not_observed"
          ? "This check could not be verified, so it remains an open risk rather than a pass."
          : "The audit observed this check failing.",
      action:
        FIX_BY_FINDING[finding.id] ??
        `Inspect how ${finding.label.toLowerCase()} is implemented, fix it, and record the evidence in the change log.`,
      acceptance: "A fresh crawl reports the check as passing, or the remaining limitation is documented with evidence.",
      verify: "Re-run the SEO audit and inspect the finding row.",
      evidence: finding.observed ?? finding.note,
      pages: finding.affectedUrls,
      findingIds: [finding.id],
    })
  }

  for (const task of BASELINE_TASKS) tasks.push(task)
  return tasks
}

function aiReportSection(analysis: SeoAnalysisReport | null, raw: string | null, parseIssue: string | null): string {
  if (!analysis) {
    if (raw) {
      return [
        "The AI reply could not be parsed into the strict report. It is reproduced exactly as received so the agent can still use it:",
        "",
        "```text",
        truncate(raw, 20_000),
        "```",
        parseIssue ? `\nParse note: ${parseIssue}` : "",
      ].join("\n")
    }
    return "_No AI report is stored for this audit._"
  }

  const issueRows = analysis.issues.map((issue, index) => [
    `${index + 1}. ${issue.title}`,
    issue.severity,
    issue.evidence,
    issue.whyItMatters,
    issue.action,
    issue.findingIds.join(", "),
    issue.pages?.join(", ") ?? "—",
  ])

  return [
    `### Headline\n\n${analysis.headline}`,
    `### Verdict\n\n${analysis.verdict}`,
    `### Score explanation\n\n${analysis.scoreExplanation}`,
    [
      "### Most critical finding",
      "",
      `**${analysis.mostCriticalFinding.title}**`,
      "",
      analysis.mostCriticalFinding.whyItMatters,
      "",
      `Evidence: ${analysis.mostCriticalFinding.evidence}`,
      "",
      `Action: ${analysis.mostCriticalFinding.action}`,
      `Finding ids: ${analysis.mostCriticalFinding.findingIds.join(", ")}`,
    ].join("\n"),
    `### Issues\n\n${table(["Issue", "Severity", "Evidence", "Why it matters", "Action", "Finding ids", "Pages"], issueRows)}`,
    `### Risks if nothing changes\n\n${bullets(analysis.risks)}`,
    `### Where to work first\n\n${
      analysis.whereToWork
        .map((item) => `- **${item.area}** — ${item.why}\n  - Action: ${item.action}\n  - Finding ids: ${item.findingIds.join(", ")}`)
        .join("\n") || "_None recorded._"
    }`,
    `### What to do next\n\n${numbered(analysis.nextSteps)}`,
  ].join("\n\n")
}

function count(value: number | null | undefined): string {
  return typeof value === "number" && !Number.isNaN(value) ? String(value) : "—"
}

interface ResolvedRun {
  verified: boolean
  pagesRead: number
  score: number | null
  assessmentAt: number | null
  credits: number | null
  sessions: number
  windowDays: number
  reporting: boolean
}

/** Header numbers come from the page when it has them, and from the journey
 * otherwise, so the same brief is built from the hero and from the report card. */
function resolvedRun(input: SeoBriefInput): ResolvedRun {
  const summary = input.journey.evidence.summary
  return {
    verified: input.run?.verified ?? input.journey.verified,
    pagesRead: input.run?.pagesRead ?? summary.pagesRead,
    score: input.run?.score ?? input.journey.diagnosis.health?.score ?? summary.seoScore,
    assessmentAt: input.run?.assessmentAt ?? input.assessment?.generatedAt ?? null,
    credits: input.run?.costCredits ?? null,
    sessions: input.run?.analyticsSessions ?? summary.analyticsSessions,
    windowDays: input.run?.windowDays ?? summary.analyticsWindowDays,
    reporting: summary.analyticsReporting,
  }
}

function runHeaderRows(input: SeoBriefInput, run: ResolvedRun): Array<[string, string]> {
  return [
    ["Site", input.siteUrl],
    ["Verified domain", input.journey.hostname ?? "—"],
    ["Domain status", run.verified ? "proved" : "not proved"],
    ["SEO score", run.score === null ? "not measured" : `${run.score}/100`],
    ["Pages read", count(run.pagesRead)],
    ["Pages crawled", count(input.journey.evidence.summary.pagesCrawled)],
    ["Assessment", run.assessmentAt ? date(run.assessmentAt) : "not run"],
    ["Analytics", run.reporting ? "reporting" : "not reporting yet"],
    ["Analytics window", `${run.windowDays} days · ${count(run.sessions)} session(s)`],
    ["Full-process cost", run.credits === null ? "—" : `${count(run.credits)} credits`],
  ]
}

/** Stage 01 beyond the source table: what the crawl covered and what it read. */
function stageOneExtras(input: SeoBriefInput): string[] {
  const summary = input.journey.evidence.summary
  const urls = (input.reading?.pages ?? []).map((page) => page.url)
  const reportState = input.journey.analysis
    ? "parsed into the strict report"
    : input.journey.analysisRaw
      ? "kept as a raw reply (not parsed)"
      : "not produced"
  return [
    "### Crawl scope and limits",
    "",
    table(
      ["Signal", "Value"],
      [
        ["Pages read", count(summary.pagesRead)],
        ["Pages crawled", summary.pagesCrawled === null ? "not available" : count(summary.pagesCrawled)],
        ["Characters read", count(input.reading?.charsRead)],
        ["Sources with usable evidence", `${summary.completedSources} of ${summary.totalSources}`],
        ["Coverage", summary.partial ? "partial" : "complete"],
        ["Can continue to the diagnosis", summary.canContinue ? "yes" : "no"],
        ["Search sample", summary.searchStatus],
        ["Analytics window", `${summary.analyticsWindowDays} days`],
      ],
    ),
    "",
    summary.note ? `**Coverage note:** ${summary.note}` : "",
    "",
    "### Crawled and read URLs",
    "",
    urls.length ? bullets(urls) : "_No page URL was recorded for this run._",
    "",
    "### Deep run status",
    "",
    input.audit
      ? bullets(
          [
            `Audit status: ${input.audit.status}`,
            `Audit recorded: ${date(input.audit.createdAt)}`,
            `Audit URL: ${input.audit.url}`,
            `AI report: ${reportState}`,
            input.journey.analysisParseIssue ? `Parse issue: ${input.journey.analysisParseIssue}` : "",
          ].filter(Boolean),
        )
      : "_No deep run has been recorded for this business yet._",
    "",
  ]
}

/** Stage 03 beyond the page rows: the eleven numbers, grouped as the page shows
 * them, the sampled-floor caveat and the site-wide findings. */
function diagnosisExtras(input: SeoBriefInput): string[] {
  const diagnosis = input.journey.diagnosis
  const health = diagnosis.health
  const rows: Array<[string, string, string]> = []
  if (health) {
    rows.push(["Checks", "SEO score", health.score === null ? "not measured" : `${health.score}/100`])
    rows.push(["Checks", "Passed", count(health.pass)])
    rows.push(["Checks", "To improve", count(health.fail)])
    rows.push(["Checks", "Not observed", count(health.notObserved)])
    rows.push(["Crawl & traffic", "Pages crawled", count(health.pagesCrawled)])
    rows.push(["Crawl & traffic", "Sessions", count(health.sessions)])
    rows.push(["Crawl & traffic", "Page views", count(health.pageViews)])
    rows.push([
      "Audience",
      "Visitors",
      health.sessions > 0 ? count(diagnosis.analytics?.visitors ?? 0) : "—",
    ])
    rows.push(["Audience", "Exits", health.sessions > 0 ? count(diagnosis.analytics?.exits ?? 0) : "—"])
    rows.push([
      "Audience",
      "Exit rate",
      health.sessions > 0 ? pct(diagnosis.analytics?.exitRate ?? 0) : "—",
    ])
    rows.push(["Conversion", "Conversion rate", pct(health.conversionRate)])
    rows.push(["Conversion", "Window", `${health.windowDays} days`])
  }
  return [
    "### Diagnosis metrics by group",
    "",
    health ? table(["Group", "Metric", "Value"], rows) : "_No health metric was recorded for this run._",
    "",
    health?.sampled
      ? "**Sampled floor:** the analytics read hit its event cap. These numbers are a sampled floor, not an exact total."
      : "",
    "",
    health && health.sessions === 0 ? "**Zero sessions:** no session was recorded in this window, so exits and exit rate cannot be measured." : "",
    "",
    "### Site-wide findings",
    "",
    diagnosis.siteWideFindings.length
      ? table(
          ["ID", "Check", "Status", "Observed"],
          diagnosis.siteWideFindings.map((finding) => [
            finding.id,
            finding.label,
            finding.status,
            finding.observed ?? finding.note ?? "—",
          ]),
        )
      : "_No site-wide finding was recorded._",
    "",
  ]
}

function suggestionTarget(file: SeoBriefSuggestionFile): string {
  if (file.scope === "page") return `page ${file.pagePath ?? "—"}`
  if (file.scope === "focus") return `focus: ${file.focus ?? "—"}`
  return file.scope === "site" ? "the whole website" : "a custom request"
}

function suggestionFilename(file: SeoBriefSuggestionFile): string {
  const slug =
    file.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || file.id
  return `${slug}.md`
}

/** Stage 05: every SEO Specialist file, with its body or its failure. */
function suggestionSection(
  input: SeoBriefInput,
  heading = "## 11. Co-founder suggestion files (Stage 05)",
): string[] {
  const files = input.suggestions ?? []
  const lines: string[] = [heading, ""]
  if (input.suggestionsNote) lines.push(`> ${input.suggestionsNote}`, "")
  if (!files.length) {
    lines.push("_No suggestion file has been generated for this business yet._", "")
    return lines
  }
  for (const file of files) {
    lines.push(
      `### ${file.title}`,
      "",
      `- File: ${suggestionFilename(file)}`,
      `- File id: ${file.id}`,
      `- Scope: ${file.scope} · ${suggestionTarget(file)}`,
      `- Status: ${file.status}`,
      `- Created: ${date(file.createdAt)}`,
      file.error ? `- Error: ${file.error}` : "",
      "",
      file.content
        ? file.content.trim()
        : `_The file body is not available (status: ${file.status})._`,
      "",
    )
  }
  return lines
}

export function buildSeoFixBrief(input: SeoBriefInput): string {
  const generatedAt = input.generatedAt ?? Date.now()
  const summary = input.journey.evidence.summary
  const audit = input.audit
  const analysis = input.journey.analysis
  const hostname =
    input.journey.hostname ?? (input.siteUrl.replace(/^https?:\/\//, "").split("/")[0] || "the site")
  const search = audit?.searchVisibility ?? input.journey.diagnosis.searchVisibility
  const findings = audit?.findings ?? input.journey.diagnosis.siteWideFindings
  const failing = findings.filter((finding) => finding.status === "fail")
  const notObserved = findings.filter((finding) => finding.status === "not_observed")
  const run = resolvedRun(input)
  const lines: string[] = []

  lines.push(
    `# SEO and AI visibility fix brief — ${hostname}`,
    "",
    `**Site:** ${input.siteUrl}`,
    `**Generated:** ${date(generatedAt)}`,
    `**Audit:** ${audit ? `${audit.status} · ${date(audit.createdAt)}` : "no stored audit"}`,
    `**Domain:** ${hostname} · ${run.verified ? "proved" : "not proved"}`,
    `**Assessment:** ${run.assessmentAt ? date(run.assessmentAt) : "not run"}`,
    `**SEO score:** ${run.score === null ? "not available" : `${run.score}/100`}`,
    `**Pages read:** ${count(run.pagesRead)} · **Pages crawled:** ${summary.pagesCrawled ?? "not available"}`,
    `**Analytics:** ${run.reporting ? "reporting" : "not reporting yet"} · ${run.windowDays} days · ${count(run.sessions)} session(s)`,
    `**Full-process cost:** ${run.credits === null ? "—" : `${count(run.credits)} credits`}`,
    `**Failing checks:** ${summary.failedChecks ?? failing.length}`,
    `**Search sample:** ${search ? `${search.status} · ${search.query} · ${search.results.length} result(s)` : "not run"}`,
    `**Analytics window:** ${summary.analyticsWindowDays} days · ${summary.analyticsSessions} session(s) · ${summary.analyticsPageViews} page view(s)`,
    "",
    "> This brief is evidence, not a promise. It contains no ranking, traffic or revenue estimate. Atai measured only what is listed below. Follow the rules in this brief and verify every change.",
    "",
    "## 1. Your job",
    "",
    "You are an AI coding agent working on the site above. Read this entire brief, inspect the codebase, and produce a safe, reviewable change set that fixes the observed issues and makes the site easier for search engines and AI answer engines to crawl, understand and cite.",
    "",
    "Deliver:",
    "",
    numbered([
      "A short change log that names every file you touched and why.",
      "The exact fixes for the observed findings, in the order given below.",
      "The baseline technical work (metadata, canonical, sitemap, robots, structured data, AI visibility, performance, trust pages).",
      "Verification evidence for each fix: commands run, responses observed and before/after values.",
      "Anything you did not do, with the reason and the next safe step.",
    ]),
    "",
    "## 2. Non-negotiable rules",
    "",
    bullets([
      "Do not fabricate rankings, impressions, search volume, organic traffic, conversion lifts or revenue outcomes.",
      "Do not keyword-stuff, buy links, hide text, fake reviews or mark up content that is not visible.",
      "Do not add `noindex` to a public page. Do not block Googlebot, CSS, JavaScript or images needed to render public pages.",
      "Do not change unrelated pages. Make the smallest safe change for each finding.",
      "Prefer server-rendered HTML and real `<a href>` links over client-only rendering and JavaScript navigation.",
      "Keep one canonical public URL per page. Redirect legacy URLs with 301; return real 404s for missing pages.",
      "If evidence is missing, inspect the live site or the code and state the assumption. Do not guess a metric.",
      "Re-run the audit after the fixes and report the actual result, even if a check still fails.",
    ]),
    "",
    "## 3. Snapshot",
    "",
    table(
      ["Signal", "Value"],
      [
        ["Business", input.businessName],
        ["Site", input.siteUrl],
        ["Hostname", hostname],
        ["Domain verified", run.verified ? "yes" : "no"],
        ["Assessment generated", run.assessmentAt ? date(run.assessmentAt) : "not run"],
        ["Pages read", count(run.pagesRead)],
        ["Analytics reporting", run.reporting ? "yes" : "no"],
        ["Full-process cost", run.credits === null ? "—" : `${count(run.credits)} credits`],
        ["Audit status", audit?.status ?? "not available"],
        ["Audit URL", audit?.url ?? input.siteUrl],
        ["Score", run.score === null ? "not available" : `${run.score}/100`],
        ["Passed checks", audit?.score.pass ?? "—"],
        ["Failing checks", audit?.score.fail ?? failing.length],
        ["Not observed", audit?.score.notObserved ?? notObserved.length],
        ["Pages crawled", summary.pagesCrawled ?? "—"],
        ["Search sample status", search?.status ?? "not run"],
        ["Search results in sample", search?.results.length ?? 0],
        ["Analytics sessions", summary.analyticsSessions],
        ["Analytics visitors", summary.analyticsVisitors],
        ["Analytics page views", summary.analyticsPageViews],
        ["Analytics exits", summary.analyticsExits],
        ["Analytics exit rate", pct(summary.analyticsExitRate)],
        ["Analytics window", `${summary.analyticsWindowDays} days`],
      ],
    ),
    "",
    "## 4. Evidence sources",
    "",
    table(
      ["Source", "Status", "Summary", "Detail"],
      input.journey.evidence.sources.map((source) => [source.title, source.status, source.summary, source.detail]),
    ),
    "",
    ...stageOneExtras(input),
    "## 5. Full audit findings",
    "",
    `This audit stored ${findings.length} finding(s): ${audit?.score.pass ?? "—"} pass, ${audit?.score.fail ?? failing.length} fail and ${audit?.score.notObserved ?? notObserved.length} not observed.`,
    "",
    table(
      ["ID", "Check", "Status", "Severity", "Observed", "Note", "Affected pages"],
      findings.map((finding) => [
        finding.id,
        finding.label,
        finding.status,
        finding.severity ?? "—",
        finding.observed ?? "—",
        finding.note ?? "—",
        findingPages(finding),
      ]),
    ),
    "",
    failing.length ? `### Failing checks to fix first\n\n${bullets(failing.map(findingLine))}` : "_No failing check was stored._",
    "",
    notObserved.length
      ? `### Unverified checks that remain open risks\n\n${bullets(notObserved.map(findingLine))}`
      : "_Every required check was observed._",
    "",
    "## 6. The AI report",
    "",
    aiReportSection(analysis, input.journey.analysisRaw, input.journey.analysisParseIssue),
    "",
  )

  lines.push("## 7. Pages read from the site", "")
  if (input.reading) {
    lines.push(
      table(
        ["Signal", "Value"],
        [
          ["Captured", date(input.reading.capturedAt)],
          ["Pages read", input.reading.pagesRead],
          ["Characters read", input.reading.charsRead],
          ["Final URL", input.reading.finalUrl ?? input.siteUrl],
          ["Redirected from", input.reading.redirectedFrom ?? "—"],
        ],
      ),
      "",
      "These are the pages and excerpts Atai actually read. Use them to judge what a crawler can see, but verify the live page before changing it.",
      "",
    )
    for (const page of input.reading.pages) {
      lines.push(
        `### ${page.url}`,
        "",
        `- Title: ${page.title ?? "—"}`,
        `- Characters returned: ${page.chars}`,
        `- Headings: ${page.headings.length ? page.headings.slice(0, 20).join(" · ") : "—"}`,
        "",
        "Excerpt:",
        "",
        "~~~text",
        truncate(page.excerpt, MAX_EXCERPT_CHARS),
        "~~~",
        "",
      )
    }
    if (input.reading.digest) {
      lines.push(
        "### Crawler digest",
        "",
        "~~~text",
        truncate(input.reading.digest, MAX_DIGEST_CHARS),
        "~~~",
        "",
      )
    }
  } else {
    lines.push("_No website reading is stored for this business._", "")
  }

  lines.push("## 8. Previous understanding and assessment", "")
  const understanding = input.journey.understanding
  if (understanding.available) {
    lines.push(
      `**Headline:** ${understanding.headline}`,
      `**Freshness:** ${understanding.freshness}`,
      `**Assessment generated:** ${date(understanding.assessmentGeneratedAt)}`,
      `**Reading captured:** ${date(understanding.readingCapturedAt)}`,
      "",
      understanding.previousUnderstanding ? `### Previous understanding\n\n${understanding.previousUnderstanding}\n` : "",
      understanding.currentPosition ? `### Current position\n\n${understanding.currentPosition}\n` : "",
      `### Strengths\n\n${bullets(understanding.strengths.map((item) => `${item.title}: ${item.detail} (${item.basis})`))}`,
      `### Challenges\n\n${bullets(understanding.challenges.map((item) => `${item.title}: ${item.detail} (${item.basis})`))}`,
      `### Opportunities\n\n${bullets(understanding.opportunities.map((item) => `${item.title}: ${item.detail} (${item.basis})`))}`,
      `### Action plan\n\n${
        understanding.actionPlan.map((group) => `**${group.horizon}**\n${bullets(group.items)}`).join("\n\n") ||
        "_None recorded._"
      }`,
      `### Open questions\n\n${bullets(understanding.openQuestions)}`,
      `### Disclosure\n\n${bullets(understanding.disclosure)}`,
      "",
    )
  } else {
    lines.push("_No previous business understanding is stored._", "")
  }

  if (input.assessment) {
    lines.push(
      "### Stored assessment detail",
      "",
      `- Generated: ${date(input.assessment.generatedAt)}`,
      `- Website analysed: ${input.assessment.evidence.websiteAnalysed ? "yes" : "no"}`,
      `- Pages crawled for the assessment: ${input.assessment.evidence.pagesCrawled}`,
      `- Owner description present: ${input.assessment.evidence.ownerDescription ? "yes" : "no"}`,
      `- Domain verified at assessment time: ${input.assessment.evidence.domainVerified ? "yes" : "no"}`,
      "",
      `**Understanding:** ${input.assessment.understanding}`,
      "",
      `**Current position:** ${input.assessment.currentPosition}`,
      "",
      `**Technical opportunities:**\n\n${bullets(input.assessment.technicalOpportunities.map((item) => `${item.title}: ${item.detail}`))}`,
      `**Marketing opportunities:**\n\n${bullets(input.assessment.marketingOpportunities.map((item) => `${item.title}: ${item.detail}`))}`,
      `**Priorities:**\n\n${
        input.assessment.priorities
          .map(
            (item) =>
              `- **${item.title}** (${item.priority}) — ${item.explanation}\n  - Why: ${item.whyItMatters}\n  - Expected outcome: ${item.expectedOutcome}\n  - Atai section: ${item.ataiSection}`,
          )
          .join("\n") || "_None recorded._"
      }`,
      `**Open questions:**\n\n${bullets(input.assessment.openQuestions)}`,
      "",
    )
  }

  lines.push(
    "## 9. Analytics and diagnosis",
    "",
    table(
      ["Signal", "Value"],
      [
        ["Window", `${summary.analyticsWindowDays} days`],
        ["Sessions", summary.analyticsSessions],
        ["Visitors", summary.analyticsVisitors],
        ["Page views", summary.analyticsPageViews],
        ["Exits", summary.analyticsExits],
        ["Exit rate", pct(summary.analyticsExitRate)],
        ["Search status", summary.searchStatus],
      ],
    ),
    "",
    `**Biggest bottleneck:** ${input.journey.diagnosis.biggestBottleneck}`,
    "",
    input.journey.diagnosis.limitations.length
      ? `**Limitations:**\n\n${bullets(input.journey.diagnosis.limitations)}`
      : "_No diagnosis limitation was recorded._",
    "",
    ...diagnosisExtras(input),
  )

  const diagnosisPages = input.journey.diagnosis.pages
  if (diagnosisPages.length) {
    lines.push(
      "### Page-level analytics",
      "",
      table(
        ["Path", "Priority", "Search", "Views", "Visitors", "Exits", "Exit rate", "Conversion"],
        diagnosisPages.map((page) => [
          page.path,
          page.priority,
          page.search,
          page.views,
          page.visitors,
          page.exits,
          pct(page.exitRate),
          pct(page.conversionRate),
        ]),
      ),
      "",
      "### Page-level diagnosis",
      "",
    )
    for (const page of diagnosisPages) {
      lines.push(
        `#### ${page.path}`,
        "",
        `- URL: ${page.url}`,
        `- Title: ${page.title ?? "—"}`,
        `- Priority: ${page.priority}`,
        `- Search sample: ${page.search}`,
        `- Observed: ${page.observed.length ? page.observed.join(" · ") : "—"}`,
        `- Possible explanation: ${page.possibleExplanation}`,
        `- Needs investigation: ${page.needsInvestigation}`,
        `- Suggested fix: ${page.fix}`,
        `- Findings: ${page.findings.length ? page.findings.map(findingLine).join("; ") : "—"}`,
        "",
      )
    }
  } else {
    lines.push("_No page-level diagnosis is available._", "")
  }

  if (search) {
    lines.push(
      "### Search sample",
      "",
      `Query: \`${search.query}\` · status: ${search.status} · checked: ${date(search.checkedAt)}`,
      "",
      search.note,
      "",
      search.results.length
        ? table(
            ["Title", "URL", "Description"],
            search.results.map((result) => [result.title, result.url, result.description ?? "—"]),
          )
        : "_The sample returned no page. This is not proof that the site is absent from every search engine._",
      "",
    )
  }

  lines.push("## 10. Evidence-backed opportunities", "")
  if (input.journey.opportunities.length) {
    for (const opportunity of input.journey.opportunities) {
      lines.push(
        `### ${opportunity.title}`,
        "",
        `- Category: ${opportunity.category}`,
        `- Priority: ${opportunity.priority}`,
        `- Scope: ${opportunity.scope}${opportunity.pagePath ? ` (${opportunity.pagePath})` : ""}`,
        `- Discovered: ${opportunity.discovered}`,
        `- Why it matters: ${opportunity.whyItMatters}`,
        `- What to improve: ${opportunity.whatToImprove}`,
        `- Pages: ${opportunity.pages.length ? opportunity.pages.join(", ") : "site-wide"}`,
        `- Evidence: ${opportunity.evidence.length ? opportunity.evidence.join(" · ") : "—"}`,
        `- Can Atai execute it: ${opportunity.canAtaiExecute ? "yes" : "no"} — ${opportunity.executionNote}`,
        opportunity.requiredInput ? `- Required input: ${opportunity.requiredInput}` : "",
        "",
      )
    }
  } else {
    lines.push("_No evidence-backed opportunity is available._", "")
  }

  lines.push(...suggestionSection(input), "")

  lines.push(
    "## 12. Fix playbook",
    "",
    "Use this playbook for the baseline work. The tasks in section 13 apply it to the evidence in this audit.",
    "",
    "### 12.1 Rendering and JavaScript SEO",
    "",
    bullets([
      "Public pages must contain their main content in the initial HTML. Use server-side rendering (SSR), static site generation (SSG) or server components; do not rely on client-only fetching for the H1, body copy, prices, course content or product data.",
      "In Next.js App Router, keep public pages as Server Components, use `generateMetadata` for per-route metadata, and `generateStaticParams` for data-driven public pages. Client components should handle interaction, not the only copy of the content.",
      "Use real paths such as `/courses/typescript-and-nextjs`, not hash routes such as `/#/courses`. Configure redirects for old paths.",
      "Check what a crawler sees with `curl -sL -A 'Googlebot' <url>` and with JavaScript disabled. The title, H1 and main copy must be present.",
    ]),
    "",
    "### 12.2 Titles, descriptions, headings and canonicals",
    "",
    bullets([
      "Every public page: one unique `<title>` (roughly 50–60 characters), one unique meta description (roughly 140–160 characters), exactly one `<h1>`, and a logical `<h2>`/`<h3>` hierarchy.",
      "Add an absolute, self-referencing `<link rel=\"canonical\" href=\"https://…\">` to every public page. The canonical must be the preferred public URL, not a redirect, staging host or parameterised duplicate.",
      "Add Open Graph and Twitter card tags for sharing. If the site has multiple languages or regions, add reciprocal `hreflang` links and a canonical per language.",
      "In Next.js, use `export const metadata` or `generateMetadata` and set `alternates.canonical`. Do not set the same title and description in a root layout and then forget to override them per page.",
    ]),
    "",
    "### 12.3 Sitemap, robots.txt and indexability",
    "",
    bullets([
      "Publish `/sitemap.xml` from the same route/data source as the site. Include only canonical, public, 200-status URLs. Exclude redirects, 404s, private pages and `noindex` pages.",
      "In Next.js App Router, add `app/sitemap.ts` that returns the public URL list; add `app/robots.ts` that allows public paths, disallows private paths and declares `sitemap: '<absolute URL>'`.",
      "Publish `/robots.txt` with a clear policy. Do not block Googlebot, CSS, JavaScript or images needed to render public pages. Return a real 404 for missing pages and a 301 for moved pages; never return a 200 page that says \"not found\".",
      "Confirm public pages are not accidentally `noindex` and do not send a conflicting `X-Robots-Tag` header.",
    ]),
    "",
    "### 12.4 AI search visibility (GEO / AEO)",
    "",
    bullets([
      "Write question-based H2/H3 headings that match how people ask search engines and AI tools. Put a direct, standalone 40–60 word answer immediately below the heading before expanding.",
      "Use scannable lists, comparison tables, definitions and dedicated FAQ sections. Keep each fact on its own line so an AI system can extract it without guessing.",
      "Name the entity consistently (brand, product, place) and explain relationships plainly. Avoid vague marketing language where a concrete fact belongs.",
      "Add an optional `/llms.txt`: a short Markdown map with the site name, a one-paragraph summary and links to the most important public pages and docs. It supplements robots.txt and the sitemap; it does not replace them.",
      "Make a deliberate AI-crawler decision in robots.txt for GPTBot, ClaudeBot, PerplexityBot, Google-Extended, CCBot and Bingbot. Do not block a crawler by accident; document the choice.",
      "Show a visible \"Last updated\" date and keep facts current. Add author names, roles and credentials where the page claims expertise.",
      "If the app already holds structured data (directories, templates, integrations or locations), generate dedicated indexable landing pages for high-intent combinations. Do not create thin duplicate pages just to add URLs.",
    ]),
    "",
    "### 12.5 Structured data (JSON-LD)",
    "",
    bullets([
      "Add JSON-LD for what the page actually shows: `Organization` and `WebSite` on the homepage, `BreadcrumbList` on inner pages, and the most specific type for the page (`Article`, `Product`/`Offer`, `FAQPage`, `HowTo`, `LocalBusiness`, `Course` or `Service`).",
      "Never mark up invisible content, fake reviews, fake prices or claims the page does not support. Structured data must match the visible page.",
      "Validate with Google's Rich Results Test and the Schema Markup Validator. Fix errors before considering the task done.",
    ]),
    "",
    "### 12.6 Architecture and internal linking",
    "",
    bullets([
      "Every important public page should be reachable within three clicks from the homepage. Add it to navigation, a hub page or a relevant in-body link.",
      "Use semantic HTML: `<header>`, `<nav>`, `<main>`, `<article>`, `<aside>`, `<footer>`. Do not use a `<div>` for every structural element.",
      "Use real `<a href=\"...\">` links for navigation. A click handler on a `<div>` or `<button>` is not a crawlable link.",
      "Add breadcrumbs and related links. Remove orphan pages or link them from a hub. Keep the sitemap and the internal link graph consistent.",
    ]),
    "",
    "### 12.7 Performance and Core Web Vitals",
    "",
    bullets([
      "Targets: LCP under 2.5s, INP under 200ms and CLS under 0.1 on mobile.",
      "Preload the hero image, set explicit `width` and `height` on images, video and ad slots, and reserve space for dynamic content.",
      "Serve WebP or AVIF, lazy-load below-the-fold media, use `next/image` or an equivalent image pipeline, and avoid shipping large client bundles for static content.",
      "Cache static assets at the CDN, compress responses, and measure with Lighthouse mobile and PageSpeed Insights before and after.",
    ]),
    "",
    "### 12.8 Trust, E-E-A-T and security",
    "",
    bullets([
      "Make About, Contact, Privacy Policy, Terms of Service and refund/cancellation pages crawlable and linked from the footer or navigation.",
      "Show author bios, roles and credentials on informational pages. Add original data, case studies or clearly sourced statistics where the site claims expertise.",
      "Enforce HTTPS site-wide and redirect HTTP to HTTPS with a 301. Add HSTS only after the redirect is verified. Keep security headers in place.",
      "Build verifiable presence on third-party review sites, industry listicles and relevant communities. Never fabricate a mention, review or award.",
      "Do not invent awards, reviews, customer counts or credentials. Trust signals must be verifiable.",
    ]),
    "",
    "### 12.9 Measurement",
    "",
    bullets([
      "Verify analytics events for the actions that matter: sign-up, purchase, lead, checkout start and contact. A test event must appear in Atai's product analytics.",
      "Use Google Search Console and Bing Webmaster Tools for index coverage and queries. Use the Rich Results Test for structured data and Lighthouse for performance.",
      "Re-run the Atai audit after the fixes. Compare the same finding ids and the same pages; do not compare a new crawl against an old score without saying so.",
      "Never infer rankings, organic traffic or conversion lift from the site-restricted search sample. It is a sample, not Search Console.",
    ]),
    "",
    "## 13. Step-by-step execution plan",
    "",
    "Work in this order. Commit after each task and keep the change set reviewable.",
    "",
  )

  const tasks = buildTasks(input)
  tasks.forEach((task, index) => {
    lines.push(
      `### Task ${index + 1} — ${task.title}`,
      "",
      `- **Why:** ${task.why}`,
      task.evidence ? `- **Evidence:** ${task.evidence}` : "",
      task.pages?.length ? `- **Pages:** ${task.pages.join(", ")}` : "",
      task.findingIds?.length ? `- **Finding ids:** ${task.findingIds.join(", ")}` : "",
      `- **What to do:** ${task.action}`,
      `- **Acceptance:** ${task.acceptance}`,
      `- **Verify:** ${task.verify}`,
      "",
    )
  })

  lines.push(
    "## 14. Acceptance checklist",
    "",
    bullets([
      "[ ] Every public page returns HTTP 200 and is not `noindex`.",
      "[ ] Every public page has a unique title, unique meta description, one H1 and a self-referencing canonical.",
      "[ ] `/sitemap.xml` returns 200 and contains every canonical public URL exactly once.",
      "[ ] `/robots.txt` returns 200, allows public pages, references the sitemap and does not block required assets.",
      "[ ] The AI-crawler policy is deliberate and documented.",
      "[ ] `/llms.txt` exists and links only to public canonical pages, if the site adopts it.",
      "[ ] JSON-LD validates and matches visible content.",
      "[ ] Important pages are reachable within three clicks and use real `<a href>` links.",
      "[ ] Mobile Core Web Vitals meet the targets or the remaining gap is documented.",
      "[ ] Trust pages (About, Contact, Privacy, Terms, refund) are crawlable and linked.",
      "[ ] The analytics events for the key actions are verified.",
      "[ ] The audit has been re-run and the before/after findings are recorded.",
      "[ ] No ranking, traffic or revenue claim was invented.",
    ]),
    "",
    "## 15. What to report back",
    "",
    "Return a short report with:",
    "",
    numbered([
      "The files changed and the reason for each change.",
      "The observed finding ids that are now fixed, and the evidence (crawl row, HTTP response, validation result).",
      "The baseline work completed (sitemap, robots, canonical, metadata, JSON-LD, llms.txt, performance, trust pages).",
      "The verification commands and their output.",
      "Anything still failing or unverified, with the exact blocker.",
      "The next safe step if the work cannot be completed in one pass.",
    ]),
    "",
    "---",
    "",
    "_Generated by Atai from the stored audit, the website reading, the product analytics and the AI report. Re-run the audit after the changes to verify the result._",
  )

  return lines.join("\n")
}

/** The downloadable Markdown file: the fix brief, with every stage's data. */
export function buildFullSeoFixBriefMarkdown(input: SeoBriefInput): string {
  return buildSeoFixBrief(input)
}

/**
 * A paste-ready report of the same five stages, sized for Notion, Linear, Slack
 * or an LLM prompt. It carries the page's content, not the fix playbook: the
 * playbook is instruction for a coding agent, not evidence the founder saw.
 */
export function buildFullSeoClipboardSummary(input: SeoBriefInput): string {
  const generatedAt = input.generatedAt ?? Date.now()
  const hostname =
    input.journey.hostname ?? (input.siteUrl.replace(/^https?:\/\//, "").split("/")[0] || "the site")
  const run = resolvedRun(input)
  const summary = input.journey.evidence.summary
  const diagnosis = input.journey.diagnosis
  const search = input.audit?.searchVisibility ?? diagnosis.searchVisibility
  const lines: string[] = []

  lines.push(
    `# SEO & conversion audit — ${hostname}`,
    "",
    `_Exported ${date(generatedAt)} · all five stages, every number the page shows._`,
    "",
    "## Header and run metadata",
    "",
    table(["Signal", "Value"], runHeaderRows(input, run)),
    "",
    "## Stage 01 — Discover: evidence and crawl",
    "",
    "### Evidence sources",
    "",
    table(
      ["Source", "Status", "Summary", "Detail"],
      input.journey.evidence.sources.map((source) => [source.title, source.status, source.summary, source.detail]),
    ),
    "",
    ...stageOneExtras(input),
    "## Stage 02 — AI Report: strict analysis",
    "",
    `**SEO score:** ${run.score === null ? "not measured" : `${run.score}/100`} · ` +
      `${count(input.audit?.score.pass ?? summary.failedChecks ?? 0)} pass · ` +
      `${count(input.audit?.score.fail ?? summary.failedChecks ?? 0)} to improve · ` +
      `${count(input.audit?.score.notObserved ?? 0)} not observed`,
    "",
    aiReportSection(input.journey.analysis, input.journey.analysisRaw, input.journey.analysisParseIssue),
    "",
    "## Stage 03 — Diagnosis: bottleneck, metrics and pages",
    "",
    `**Biggest bottleneck:** ${diagnosis.biggestBottleneck}`,
    "",
    ...diagnosisExtras(input),
  )

  if (diagnosis.pages.length) {
    lines.push(
      "### Audited pages",
      "",
      table(
        ["Path", "Priority", "Search", "Views", "Visitors", "Exits", "Exit rate", "Conversion"],
        diagnosis.pages.map((page) => [
          page.path,
          page.priority,
          page.search,
          count(page.views),
          count(page.visitors),
          count(page.exits),
          pct(page.exitRate),
          pct(page.conversionRate),
        ]),
      ),
      "",
    )
    for (const page of diagnosis.pages) {
      lines.push(
        `#### ${page.path}`,
        "",
        `- URL: ${page.url}`,
        `- Title: ${page.title ?? "—"}`,
        `- Priority: ${page.priority} · search sample: ${page.search}`,
        `- Observed: ${page.observed.length ? page.observed.join(" · ") : "—"}`,
        `- Possible explanation: ${page.possibleExplanation}`,
        `- Needs investigation: ${page.needsInvestigation}`,
        `- Suggested fix: ${page.fix}`,
        `- Findings: ${page.findings.length ? page.findings.map(findingLine).join("; ") : "—"}`,
        "",
      )
    }
  } else {
    lines.push("_No audited page is available for this run._", "")
  }

  if (search) {
    lines.push(
      "### Search sample",
      "",
      `Query: \`${search.query}\` · status: ${search.status} · checked: ${date(search.checkedAt)}`,
      "",
      search.note,
      "",
      search.results.length
        ? table(
            ["Title", "URL", "Description"],
            search.results.map((result) => [result.title, result.url, result.description ?? "—"]),
          )
        : "_The sample returned no page. This is not proof that the site is absent from every search engine._",
      "",
    )
  } else {
    lines.push("### Search sample", "", "_No search sample was run for this audit._", "")
  }

  lines.push(
    "### Diagnosis limitations",
    "",
    diagnosis.limitations.length ? bullets(diagnosis.limitations) : "_None recorded._",
    "",
    "## Stage 04 — Opportunities",
    "",
  )
  if (input.journey.opportunities.length) {
    for (const opportunity of input.journey.opportunities) {
      lines.push(
        `### ${opportunity.title}`,
        "",
        `- Category: ${opportunity.category} · priority: ${opportunity.priority} · scope: ${opportunity.scope}` +
          (opportunity.pagePath ? ` (${opportunity.pagePath})` : ""),
        `- Discovered: ${opportunity.discovered}`,
        `- Why it matters: ${opportunity.whyItMatters}`,
        `- What to improve: ${opportunity.whatToImprove}`,
        `- Pages: ${opportunity.pages.length ? opportunity.pages.join(", ") : "site-wide"}`,
        `- Evidence: ${opportunity.evidence.length ? opportunity.evidence.join(" · ") : "—"}`,
        `- Can Atai execute it: ${opportunity.canAtaiExecute ? "yes" : "no"} — ${opportunity.executionNote}`,
        opportunity.requiredInput ? `- Required input: ${opportunity.requiredInput}` : "",
        "",
      )
    }
  } else {
    lines.push("_No evidence-backed opportunity is available yet._", "")
  }

  lines.push(...suggestionSection(input, "## Stage 05 — Suggestions: SEO Specialist files"))

  return lines
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
}
