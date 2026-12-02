import type { ProductFunnel } from "@/lib/analytics/product/insights"
import type { ProductSummary } from "@/lib/analytics/product/summary"

/**
 * A downloadable brief for a coding agent, built from the same events the
 * analytics page already shows. It never calls a model and never charges a
 * credit: the page generated it, the agent implements it.
 *
 * The brief opens with guardrails because the agent is being pointed at a
 * live site: the friction is UI/UX, and an auth or schema "fix" made in
 * passing is a production incident, not an improvement.
 */

export type AnalyticsIssueKind = "rage_clicks" | "dead_clicks" | "high_exit" | "funnel_dropoff"

export interface AnalyticsIssue {
  kind: AnalyticsIssueKind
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
}

/** A page needs both volume and a majority leaving to count as a leak. */
const EXIT_MIN_SESSIONS = 3
const EXIT_MIN_RATE = 0.5
/** A funnel step needs a real sample and a real loss to be actionable. */
const FUNNEL_MIN_REACHED = 5
const FUNNEL_MIN_DROP = 0.4
const MAX_ISSUES = 8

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
 * The friction the recorded events actually support: rage clicks, dead clicks,
 * pages that end visits, and the worst funnel drop. A page with no events, or
 * with signals too thin to act on, produces no issue — and therefore no prompt.
 */
export function analyticsIssues({ summary, funnel }: AnalyticsIssueInput): AnalyticsIssue[] {
  const issues: AnalyticsIssue[] = []

  for (const target of summary.engagement.topRageTargets.slice(0, 3)) {
    if (target.count <= 0) continue
    issues.push({
      kind: "rage_clicks",
      path: target.path,
      title: `Rage clicks on ${quote(target.label)}`,
      evidence: `${plural(target.count, "rage click")} on ${target.label} at ${target.path} in the last ${summary.windowDays} days.`,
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
      path: target.path,
      title: `Dead clicks on ${quote(target.label)}`,
      evidence: `${plural(target.count, "dead click")} on ${target.label} at ${target.path} in the last ${summary.windowDays} days.`,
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
      path: funnel.steps[0]?.label || "/",
      title: `Visitors drop between ${quote(previous.label)} and ${quote(step.label)}`,
      evidence: `${plural(step.dropped, "session")} of ${previous.reached} (${percent(step.dropOffRate)}) did not reach ${quote(step.label)}.`,
      meaning: `The work or confusion happens at ${quote(previous.label)}, before the step that is lost.`,
      fix: `Reduce the work at ${quote(previous.label)}: fewer fields, clearer labels, inline validation and a visible progress cue. Check the error state when the action fails — a silent failure reads as an ignored click.`,
      weight: step.dropped,
    })
  }

  return issues.sort((a, b) => b.weight - a.weight || a.path.localeCompare(b.path)).slice(0, MAX_ISSUES)
}

export interface AnalyticsBriefInput extends AnalyticsIssueInput {
  businessName: string
  hostname: string | null
  windowDays: number
  generatedAt?: number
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

function hostLabel(hostname: string | null, fallback: string): string {
  if (!hostname) return fallback
  try {
    return new URL(hostname).hostname
  } catch {
    return hostname
  }
}

function stamp(ms: number): string {
  return new Date(ms).toISOString().replace("T", " ").replace(/\.\d{3}Z$/, " UTC")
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

/**
 * The Markdown a founder hands to Cursor, Lovable, Bolt, Replit or any agent.
 * Guardrails come first; the evidence and the fixes come after.
 */
export function buildAnalyticsFixBrief(input: AnalyticsBriefInput): string {
  const generatedAt = input.generatedAt ?? Date.now()
  const issues = analyticsIssues(input)
  const { summary } = input
  const site = hostLabel(input.hostname, input.businessName)

  const lines = [
    `# Analytics fix brief — ${site}`,
    "",
    `${input.businessName} · generated ${stamp(generatedAt)} · last ${summary.windowDays} days · ${plural(summary.sessions, "session")} · ${plural(summary.visitors, "visitor")}`,
    "",
    GUARDRAILS,
    "",
    "## What the data says",
    "",
    `- Sessions: ${summary.sessions}`,
    `- Visitors: ${summary.visitors}`,
    `- Page views: ${summary.pageViews}`,
    `- Leave after one page: ${percent(summary.bounceRate)}`,
    `- Conversion rate: ${percent(summary.conversionRate)}`,
    `- Median session: ${summary.medianSessionMs ? `${Math.round(summary.medianSessionMs / 1000)}s` : "not recorded"}`,
    "",
    "## Issues to fix",
    "",
    issues.length > 0
      ? issues.map((issue, index) => issueSection(issue, index)).join("\n\n")
      : "_No actionable friction was found in this window._",
    "",
    "## Verification",
    "",
    "- Re-read the same window after the fix; the signal that raised the issue must fall (rage/dead clicks to zero, the page's exit rate below half, the funnel step's loss below 40%).",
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
