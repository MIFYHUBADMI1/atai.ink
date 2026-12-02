import { confidenceView } from "@/lib/analytics/product/confidence"
import type { ProductFunnel, ProductRetention } from "@/lib/analytics/product/insights"
import type { ProductSummary } from "@/lib/analytics/product/summary"

/**
 * A downloadable brief for a coding agent, built from the same events the
 * analytics page already shows. It never calls a model and never charges a
 * credit: the page generated it, the agent implements it.
 *
 * Every detector reads the recorded window, and each one needs both volume and
 * a real loss before it becomes an issue — a page with two views and one exit
 * is not a leak, it is a quiet week.
 *
 * The brief opens with guardrails because the agent is being pointed at a
 * live site: the friction is UI/UX, and an auth or schema "fix" made in
 * passing is a production incident, not an improvement.
 */

export type AnalyticsIssueKind =
  | "rage_clicks"
  | "dead_clicks"
  | "high_exit"
  | "funnel_dropoff"
  | "form_dropoff"
  | "shallow_scroll"
  | "high_bounce"
  | "low_conversion"
  | "weak_retention"

export interface AnalyticsIssue {
  kind: AnalyticsIssueKind
  /** Short pill label for the modal: RAGE, DEAD, EXIT, FUNNEL, FORM, SCROLL, BOUNCE, GOAL, RETURN. */
  badge: string
  /** The number the modal shows on the right, e.g. "7×" or "20%". */
  metric: string
  /** The page the agent should open first. */
  path: string
  title: string
  evidence: string
  meaning: string
  fix: string
  /** How much traffic it touches — used to order the brief. */
  weight: number
}

export interface AnalyticsIssueInput {
  summary: ProductSummary
  funnel: ProductFunnel
  /** Cohorts are optional: a window shorter than a day has none. */
  retention?: ProductRetention | null
}

/** A page needs both volume and a majority leaving to count as a leak. */
const EXIT_MIN_SESSIONS = 3
const EXIT_MIN_RATE = 0.4
/** A funnel step needs a real sample and a real loss to be actionable. */
const FUNNEL_MIN_REACHED = 5
const FUNNEL_MIN_DROP = 0.3
/** A form needs a few starts before an abandonment rate means anything. */
const FORM_MIN_STARTS = 3
const FORM_MAX_COMPLETION = 0.5
/** Scroll advice needs a few samples per page and a shallow read. */
const SCROLL_MIN_SAMPLES = 3
const SCROLL_MAX_DEPTH = 0.4
/** Site-level bounce needs a window with real traffic. */
const BOUNCE_MIN_SESSIONS = 10
const BOUNCE_MIN_RATE = 0.7
/** Conversion advice only when the app recorded conversions at all. */
const CONVERSION_MIN_SESSIONS = 30
const CONVERSION_MAX_RATE = 0.02
/** Retention advice needs a cohort large enough to read. */
const RETENTION_MIN_USERS = 10
const RETENTION_MAX_RATE = 0.2
const MAX_ISSUES = 8

/**
 * The order a founder should read the list in: a button that ignores presses
 * hurts every visitor who meets it, a page that ends visits hurts their walk
 * through the product, and a short read on a marketing page is the softest
 * signal of the four. Within a tier the busier finding wins.
 */
const ISSUE_TIERS: Record<AnalyticsIssueKind, number> = {
  rage_clicks: 1,
  dead_clicks: 2,
  high_exit: 3,
  funnel_dropoff: 3,
  form_dropoff: 4,
  high_bounce: 4,
  low_conversion: 4,
  weak_retention: 4,
  shallow_scroll: 5,
}

/**
 * Auth and utility routes fit a single screen, so "read 0% of the way down"
 * is the page working, not a finding. Ranking those first buried the rage
 * clicks that actually cost visits.
 */
const NON_SCROLL_PATHS: RegExp[] = [
  /^\/login(\/|$)/,
  /^\/register(\/|$)/,
  /^\/signin(\/|$)/,
  /^\/sign-in(\/|$)/,
  /^\/signup(\/|$)/,
  /^\/sign-up(\/|$)/,
  /^\/auth(\/|$)/,
  /^\/reset-password(\/|$)/,
  /^\/forgot-password(\/|$)/,
  /^\/verify-email(\/|$)/,
]

export function isUtilityPath(path: string): boolean {
  const clean = path.split("?")[0].trim().toLowerCase()
  return NON_SCROLL_PATHS.some((pattern) => pattern.test(clean))
}

function plural(count: number, one: string, many = `${one}s`): string {
  return `${count} ${count === 1 ? one : many}`
}

function percent(rate: number): string {
  return `${Math.round(Math.max(0, Math.min(1, rate)) * 100)}%`
}

function quote(value: string): string {
  return `“${value}”`
}

/**
 * The friction the recorded events actually support, across every part of the
 * window: clicks, exits, funnels, forms, scroll, conversion, bounce and
 * return visits. Ordering is by the traffic each issue touches.
 */
export function analyticsIssues({ summary, funnel, retention }: AnalyticsIssueInput): AnalyticsIssue[] {
  const issues: AnalyticsIssue[] = []
  const days = summary.windowDays

  for (const target of summary.engagement.topRageTargets.slice(0, 3)) {
    if (target.count <= 0) continue
    issues.push({
      kind: "rage_clicks",
      badge: "RAGE",
      metric: `${target.count}×`,
      path: target.path,
      title: `Rage clicks on ${quote(target.label)}`,
      evidence: `${plural(target.count, "rage click")} on ${target.label} at ${target.path} in the last ${days} days.`,
      meaning:
        "People pressed this control again and again, which usually means it looked clickable but nothing happened, or it stayed disabled without saying why.",
      fix: "Make the control answer the first press: show a pending state, disable it only with a visible reason, or repair the handler/route behind it. A click that opens something should open it without a page reload.",
      weight: target.count,
    })
  }

  for (const target of summary.engagement.topDeadTargets.slice(0, 3)) {
    if (target.count <= 0) continue
    issues.push({
      kind: "dead_clicks",
      badge: "DEAD",
      metric: `${target.count}×`,
      path: target.path,
      title: `Dead clicks on ${quote(target.label)}`,
      evidence: `${plural(target.count, "dead click")} on ${target.label} at ${target.path} in the last ${days} days.`,
      meaning:
        "A dead click is a press on something that is not a control — a styled box, an image, or a label that looks like a link.",
      fix: "Either make the element act (a real link or button, with a focus state) or stop it looking interactive. Do not attach a handler to a decorative element just to satisfy the metric.",
      weight: target.count,
    })
  }

  for (const page of summary.topPages) {
    if (page.exits < EXIT_MIN_SESSIONS || page.views <= 0) continue
    const rate = page.exits / page.views
    if (rate < EXIT_MIN_RATE) continue
    issues.push({
      kind: "high_exit",
      badge: "EXIT",
      metric: percent(rate),
      path: page.path,
      title: `${quote(page.path)} ends too many visits`,
      evidence: `${plural(page.exits, "session")} ended here — ${percent(rate)} of its ${plural(page.views, "view")}.`,
      meaning:
        "Visitors arrive and leave without going deeper. Usually the next step is missing, the page asks for work without a clear reward, or a submit leaves the visitor on a blank screen.",
      fix: "Give the page one obvious next action above the fold. If it is a form result, confirm what happened and offer the next step instead of an empty page. If the page is a landing page, make the call to action unambiguous.",
      weight: page.exits,
    })
  }

  for (let index = 1; index < funnel.steps.length; index += 1) {
    const previous = funnel.steps[index - 1]
    const step = funnel.steps[index]
    if (previous.reached < FUNNEL_MIN_REACHED) continue
    if (step.dropOffRate < FUNNEL_MIN_DROP) continue
    issues.push({
      kind: "funnel_dropoff",
      badge: "FUNNEL",
      metric: percent(step.dropOffRate),
      path: funnel.steps[0]?.label || "/",
      title: `Visitors drop between ${quote(previous.label)} and ${quote(step.label)}`,
      evidence: `${plural(step.dropped, "session")} of ${previous.reached} (${percent(step.dropOffRate)}) did not reach ${quote(step.label)}.`,
      meaning: `The work or confusion happens at ${quote(previous.label)}, before the step that is lost.`,
      fix: `Reduce the work at ${quote(previous.label)}: fewer fields, clearer labels, inline validation and a visible progress cue. Check the error state when the action fails — a silent failure reads as an ignored click.`,
      weight: step.dropped,
    })
  }

  for (const form of summary.forms.slice(0, 2)) {
    if (form.started < FORM_MIN_STARTS) continue
    if (form.completionRate > FORM_MAX_COMPLETION) continue
    issues.push({
      kind: "form_dropoff",
      badge: "FORM",
      metric: percent(1 - form.completionRate),
      path: "/",
      title: `Form ${quote(form.id)} loses most of the people who start it`,
      evidence: `${plural(form.started, "start")} → ${form.submitted} submitted (${percent(form.completionRate)}); ${plural(form.abandoned, "abandon")}${form.errors > 0 ? ` and ${plural(form.errors, "error")}` : ""}.`,
      meaning:
        "People begin the form and stop before it is sent. The friction is inside it: unclear labels, validation that hides the mistake, or a submit that gives no sign it worked.",
      fix: "Validate each field where it is filled and say what is wrong in plain words next to it. Keep the values when submission fails, make the submit state visible, and remove fields that are not needed to complete the task.",
      weight: form.abandoned,
    })
  }

  for (const page of summary.scroll.byPage) {
    if (page.samples < SCROLL_MIN_SAMPLES) continue
    if (page.averageDepth > SCROLL_MAX_DEPTH) continue
    if (isUtilityPath(page.path)) continue
    issues.push({
      kind: "shallow_scroll",
      badge: "SCROLL",
      metric: percent(page.averageDepth),
      path: page.path,
      title: `${quote(page.path)} is read only ${percent(page.averageDepth)} of the way down`,
      evidence: `${plural(page.samples, "scroll sample")} averaged ${percent(page.averageDepth)} depth on this page.`,
      meaning:
        "Visitors stop reading early. Either the page asks for attention before it gives anything back, or the content they came for sits below the fold.",
      fix: "Lead with the outcome on the first screen: one clear heading, one sentence of proof and the next action. Move details below and cut what repeats.",
      weight: page.samples,
    })
  }

  if (summary.sessions >= BOUNCE_MIN_SESSIONS && summary.bounceRate >= BOUNCE_MIN_RATE) {
    issues.push({
      kind: "high_bounce",
      badge: "BOUNCE",
      metric: percent(summary.bounceRate),
      path: "/",
      title: "Most visits end on the first page",
      evidence: `${percent(summary.bounceRate)} of ${plural(summary.sessions, "session")} left after a single page view.`,
      meaning:
        "The first screen does not answer what the visitor came for, or the path forward is not visible without scrolling.",
      fix: "Make the first screen name the offer, show the next action and load fast on a phone. If the entry page is a landing page, put one call to action above the fold and repeat it once further down.",
      weight: Math.round(summary.sessions * summary.bounceRate),
    })
  }

  const recordedConversions = summary.conversions.length > 0 || summary.uniqueConverters > 0
  if (
    recordedConversions &&
    summary.sessions >= CONVERSION_MIN_SESSIONS &&
    summary.conversionRate < CONVERSION_MAX_RATE
  ) {
    issues.push({
      kind: "low_conversion",
      badge: "GOAL",
      metric: percent(summary.conversionRate),
      path: "/",
      title: "Visitors rarely reach a conversion",
      evidence: `${summary.uniqueConverters} of ${plural(summary.visitors, "visitor")} converted (${percent(summary.conversionRate)}) across ${plural(summary.sessions, "session")}.`,
      meaning:
        "The goal is recorded but rarely reached. Either it is hard to find, the steps before it are heavy, or a failure state is sending people away silently.",
      fix: "Make the goal visible from the pages that lead to it, reduce the steps in between, and check the error state on the way. Name the benefit next to the action, not only the action.",
      weight: summary.sessions - summary.uniqueConverters,
    })
  }

  const cohort = (retention?.cohorts ?? [])
    .filter((item) => item.users >= RETENTION_MIN_USERS && item.retained.length > 1)
    .sort((a, b) => b.users - a.users)[0]
  if (cohort) {
    const rate = cohort.retained[1] / Math.max(1, cohort.users)
    if (rate < RETENTION_MAX_RATE) {
      issues.push({
        kind: "weak_retention",
        badge: "RETURN",
        metric: percent(rate),
        path: "/",
        title: "Few visitors come back",
        evidence: `${cohort.retained[1]} of ${cohort.users} visitors from the ${cohort.cohort} cohort returned in the next ${retention?.unit ?? "period"}.`,
        meaning:
          "A first visit rarely turns into a second. People found what they needed once, or nothing asked them to return.",
        fix: "End the first session with a reason to come back (saved work, a clear next step, an optional reminder) and make the returning state — empty states, saved items, history — worth opening.",
        weight: cohort.users,
      })
    }
  }

  return issues
    .sort(
      (a, b) =>
        ISSUE_TIERS[a.kind] - ISSUE_TIERS[b.kind] ||
        b.weight - a.weight ||
        a.path.localeCompare(b.path) ||
        a.title.localeCompare(b.title),
    )
    .slice(0, MAX_ISSUES)
}

export interface AnalyticsBriefInput extends AnalyticsIssueInput {
  businessName: string
  hostname: string | null
  windowDays: number
  generatedAt?: number
}

function hostLabel(hostname: string | null, fallback: string): string {
  if (!hostname) return fallback
  try {
    return new URL(hostname).hostname
  } catch {
    return hostname
  }
}

export function analyticsFixBriefFilename(hostname: string | null | undefined, generatedAt = Date.now()): string {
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
  return `analytics-fix-brief-${safeHost}-${day}.md`
}

function stamp(ms: number): string {
  return new Date(ms).toISOString().replace("T", " ").replace(/\.\d{3}Z$/, " UTC")
}

function money(minor: number, currency: string): string {
  return `${(minor / 100).toFixed(2)} ${currency}`
}

const GUARDRAILS = `## Coding Agent Guardrails

You are fixing observed UI/UX friction on a live product. Read these before you change anything.

- Fix only the interface problems listed below: layout, copy, hit targets, focus and hover states, empty states, error states and the interaction flow around them.
- Do not change authentication, sessions, sign-in, permissions or access checks.
- Do not change database schemas, migrations, or the shape of any stored record.
- Do not change billing, credits, pricing, plans or entitlement logic.
- Do not change analytics collection: keep the snippet, the SDK calls, event names, properties and the collector contract exactly as they are.
- Do not change public API contracts or environment variables.
- Do not add dependencies. Prefer the smallest diff in the existing components.
- Keep the existing tests green; add a test only where the fix cannot be observed by one.
- If a fix would require any of the above, stop and report it instead of making the change.`

function issueSection(issue: AnalyticsIssue, index: number): string {
  return [
    `### ${index + 1}. ${issue.title}`,
    "",
    `- Page: \`${issue.path}\``,
    `- Evidence: ${issue.evidence}`,
    `- What it means: ${issue.meaning}`,
    `- Fix: ${issue.fix}`,
  ].join("\n")
}

function topList(rows: Array<{ label: string; count: number }>, limit: number): string {
  return rows
    .slice(0, limit)
    .map((row) => `${row.label} ${row.count}`)
    .join(" · ")
}

/**
 * Everything the window recorded, in the order an agent should read it:
 * guardrails, the numbers, how people move, then the issues and how to check
 * the fix. A line the window had nothing for is left out.
 */
export function buildAnalyticsFixBrief(input: AnalyticsBriefInput): string {
  const generatedAt = input.generatedAt ?? Date.now()
  const issues = analyticsIssues(input)
  const { summary } = input
  const site = hostLabel(input.hostname, input.businessName)

  const numbers: string[] = [
    `- Sessions: ${summary.sessions} · visitors: ${summary.visitors} (${summary.newVisitors} new, ${summary.returningVisitors} returning)`,
    `- Page views: ${summary.pageViews} · ${summary.pagesPerSession.toFixed(1)} pages per session`,
    `- Leave after one page: ${percent(summary.bounceRate)}`,
    `- Conversion rate: ${percent(summary.conversionRate)} (${summary.uniqueConverters} unique converters)`,
  ]
  if (summary.medianSessionMs) numbers.push(`- Median session: ${Math.round(summary.medianSessionMs / 1000)}s`)
  if (summary.devices.length > 0) {
    const total = summary.devices.reduce((sum, item) => sum + item.sessions, 0) || 1
    numbers.push(
      `- Devices: ${summary.devices
        .slice(0, 3)
        .map((item) => `${item.device} ${percent(item.sessions / total)}`)
        .join(" · ")}`,
    )
  }
  if (summary.channels.length > 0) {
    const total = summary.channels.reduce((sum, item) => sum + item.sessions, 0) || 1
    numbers.push(
      `- Channels: ${summary.channels
        .slice(0, 3)
        .map((item) => `${item.channel} ${percent(item.sessions / total)}`)
        .join(" · ")}`,
    )
  }
  if (summary.referrers.length > 0) {
    numbers.push(
      `- Referrers: ${topList(
        summary.referrers.map((item) => ({ label: item.host, count: item.sessions })),
        3,
      )}`,
    )
  }
  if (summary.geo.countries.length > 0) {
    numbers.push(
      `- Countries: ${topList(
        summary.geo.countries.map((item) => ({ label: item.name, count: item.visitors })),
        3,
      )}`,
    )
  }
  if (summary.scroll.samples > 0 && typeof summary.scroll.averageDepth === "number") {
    numbers.push(
      `- Scroll depth: ${percent(summary.scroll.averageDepth)} average over ${plural(summary.scroll.samples, "sample")}`,
    )
  }
  if (summary.revenue.byCurrency.length > 0) {
    numbers.push(
      `- Revenue: ${summary.revenue.byCurrency
        .map((item) => `${money(item.totalMinor, item.currency)} (${plural(item.conversions, "conversion")})`)
        .join(" · ")}`,
    )
  }
  if (summary.conversions.length > 0) {
    numbers.push(
      `- Conversions recorded: ${topList(
        summary.conversions.map((item) => ({ label: item.name, count: item.count })),
        4,
      )}`,
    )
  }
  if (summary.intent.averageScore > 0) {
    numbers.push(
      `- Intent: ${Math.round(summary.intent.averageScore)}/100 average (high ${summary.intent.high} · medium ${summary.intent.medium} · low ${summary.intent.low})`,
    )
  }
  if (summary.sampled) {
    numbers.push("- The read hit its event cap: these numbers are a floor, not a total.")
  }

  const movement: string[] = []
  if (summary.journeys.length > 0) {
    movement.push(
      `- Journeys: ${summary.journeys
        .slice(0, 5)
        .map((journey) => `${journey.steps.join(" → ")} (${plural(journey.sessions, "session")})`)
        .join("; ")}`,
    )
  }
  if (summary.entryPages.length > 0) {
    movement.push(
      `- Entry pages: ${topList(
        summary.entryPages.map((page) => ({ label: page.path, count: page.sessions })),
        3,
      )}`,
    )
  }
  if (summary.exitPages.length > 0) {
    movement.push(
      `- Exit pages: ${topList(
        summary.exitPages.map((page) => ({ label: page.path, count: page.sessions })),
        3,
      )}`,
    )
  }
  if (summary.topPages.length > 0) {
    movement.push(
      `- Most viewed: ${summary.topPages
        .slice(0, 3)
        .map(
          (page) =>
            `${page.path} (${page.views}${page.medianMs ? `, ${Math.round(page.medianMs / 1000)}s median` : ""})`,
        )
        .join(" · ")}`,
    )
  }

  const confidence = confidenceView(summary)
  const confidenceBlock = [
    `## Sample confidence — ${confidence.label} (${confidence.headline})`,
    "",
    confidence.detail,
    ...(confidence.caveats.length > 0 ? ["", ...confidence.caveats.map((caveat) => `- ${caveat}`)] : []),
    "",
  ]

  const lines = [
    `# Analytics fix brief — ${site}`,
    "",
    `${input.businessName} · generated ${stamp(generatedAt)} · last ${summary.windowDays} days · ${plural(summary.sessions, "session")} · ${plural(summary.visitors, "visitor")}`,
    "",
    GUARDRAILS,
    "",
    ...confidenceBlock,
    "## What the data says",
    "",
    ...numbers,
    "",
    ...(movement.length > 0 ? ["## How people move", "", ...movement, ""] : []),
    "## Issues to fix",
    "",
    issues.length > 0
      ? issues.map((issue, index) => issueSection(issue, index)).join("\n\n")
      : "_No actionable friction was found in this window._",
    "",
    "## Verification",
    "",
    "- Re-read the same window after the fix; the signal that raised the issue must fall (rage/dead clicks to zero, the page's exit rate below half, the funnel step's loss below 40%, the form's completion above half).",
    "- Check the flow on a phone as well as a desktop.",
    "- Confirm nothing else moved: the snippet and SDK calls are unchanged, sign-in still works, and the existing test suite passes.",
    "",
    "## Provenance",
    "",
    "This brief was built in the browser from this window's recorded events. No model call, no credits, and every number above was reported by the collector.",
    "",
  ]

  return lines.join("\n")
}
