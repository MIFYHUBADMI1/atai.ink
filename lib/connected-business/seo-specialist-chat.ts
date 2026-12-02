/** Flat price of one SEO Specialist message. Same as the Analytics Team. */
export const SEO_SPECIALIST_CHAT_CREDITS = 20

export type SeoSpecialistContextKind = "finding" | "issue" | "page" | "opportunity" | "suggestion" | "audit"

/** What the founder clicked. Sent with every turn so the specialist answers
 * about the item on screen, not the audit in general. */
export interface SeoSpecialistContext {
  id: string
  kind: SeoSpecialistContextKind
  title: string
  severity?: "critical" | "high" | "medium" | "low" | "info" | null
  status?: string | null
  evidence?: string | null
  action?: string | null
  path?: string | null
  detail?: string | null
}

export interface SeoSpecialistStarter {
  id: string
  question: string
}

/** The chips are generated from the clicked item, so the first click asks about
 * what the founder is actually looking at. */
export function seoSpecialistStarterQuestions(
  context: SeoSpecialistContext | null,
): SeoSpecialistStarter[] {
  const target = context?.path ? `\`${context.path}\`` : "this item"
  switch (context?.kind) {
    case "finding":
    case "issue":
      return [
        { id: "nextjs", question: "How do I fix this in Next.js? Show me the exact change." },
        { id: "crawl", question: "Give me the exact robots.txt or sitemap change this needs." },
        { id: "stage-five", question: "Turn this into a Stage 05 file suggestion." },
      ]
    case "page":
      return [
        { id: "page-fix", question: `Why is ${target} losing visitors, and what do I change first?` },
        { id: "metadata", question: `Write the title and meta description ${target} should use.` },
        { id: "stage-five", question: "Turn this into a Stage 05 file suggestion." },
      ]
    case "opportunity":
      return [
        { id: "plan", question: "Turn this opportunity into a step-by-step plan I can hand to a coding agent." },
        { id: "effort", question: "How much work is this, and what should I do first?" },
        { id: "stage-five", question: "Turn this into a Stage 05 file suggestion." },
      ]
    case "suggestion":
      return [
        { id: "review", question: "Review this suggestion file — what is missing or risky?" },
        { id: "apply", question: "How do I apply this file to the site safely?" },
      ]
    default:
      return [
        { id: "start", question: "Where should I start with this audit?" },
        { id: "score", question: "What does the SEO score actually measure?" },
        { id: "blocked", question: "What is stopping search engines from finding this site?" },
      ]
  }
}

/** The subtitle line in the drawer header. */
export function seoSpecialistSnapshotLabel(hostname: string | null | undefined, score: number | null): string {
  const site = hostname?.trim() || "this site"
  return score === null ? `${site} · no score yet` : `${site} · ${score}/100`
}

export interface SeoSpecialistWorklogStep {
  label: string
  detail?: string
}

function quoteAsk(message: string): string {
  const ask = message.replace(/\s+/g, " ").trim()
  return ask.length > 72 ? `${ask.slice(0, 71).trimEnd()}…` : ask
}

/** Shown while the reply streams. Every line names SEO work the turn performs. */
export function buildSeoSpecialistWorklogSteps(input: {
  message: string
  hostname?: string | null
  context?: SeoSpecialistContext | null
}): SeoSpecialistWorklogStep[] {
  const steps: SeoSpecialistWorklogStep[] = [
    {
      label: "Opening the audit",
      detail: input.hostname ? `Reading the stored crawl and report for ${input.hostname}` : "Reading the stored crawl and report",
    },
    { label: "Reading findings and pages", detail: "Checks, severities, page-level evidence and the search sample" },
  ]
  if (input.context) {
    steps.push({
      label: `Focusing on “${input.context.title}”`,
      detail: input.context.kind === "page" ? `Page ${input.context.path ?? ""}`.trim() : `Selected ${input.context.kind}`,
    })
  }
  steps.push(
    { label: "Ranking fixes by impact", detail: "Crawlability and indexability before copy changes" },
    {
      label: "Writing from the snapshot",
      detail: `Answering “${quoteAsk(input.message)}” without leaving the recorded evidence`,
    },
  )
  return steps
}

/** The request a "Apply to Suggestions (Stage 05)" click sends. The file is a
 * plan written from this answer, never a copy of the transcript. */
export function suggestionRequestFromReply(input: {
  reply: string
  context: SeoSpecialistContext | null
}): { scope: "page" | "site"; pagePath?: string; request: string } {
  const reply = input.reply.replace(/\s+/g, " ").trim()
  const clipped = reply.length > 1_800 ? `${reply.slice(0, 1_800).trimEnd()}…` : reply
  const header = input.context
    ? `Write the Stage 05 file for “${input.context.title}”${input.context.path ? ` (${input.context.path})` : ""}. `
    : "Write the Stage 05 file for the next fix in this audit. "
  const pagePath = input.context?.kind === "page" ? input.context.path ?? undefined : undefined
  return {
    scope: pagePath ? "page" : "site",
    ...(pagePath ? { pagePath } : {}),
    request: `${header}Base it on this specialist answer, and rewrite it as a file an AI coding agent can follow:\n\n${clipped}`,
  }
}

export const SEO_SPECIALIST_ACTION_EVENT = "atai:seo-specialist:action"

/**
 * What the specialist may ask the page to do. Actions are emitted by the model
 * as a fenced block, executed by the page the founder is already on, so every
 * privileged call (a charged suggestion file) still runs under the founder's
 * own session — the model never gets a credential of its own.
 */
export type SeoSpecialistAction =
  | { type: "open_stage"; stage: "discover" | "understand" | "diagnose" | "opportunities" | "suggestions" }
  | { type: "create_suggestion"; scope: "page" | "site"; pagePath?: string; request: string }
  | { type: "copy_fix"; text: string }

const ACTION_FENCE = /```atai-action[ \t]*\n([\s\S]*?)```/g
const STAGES = new Set(["discover", "understand", "diagnose", "opportunities", "suggestions"])

function toAction(value: unknown): SeoSpecialistAction | null {
  if (!value || typeof value !== "object") return null
  const raw = value as Record<string, unknown>
  if (raw.type === "open_stage") {
    return typeof raw.stage === "string" && STAGES.has(raw.stage)
      ? { type: "open_stage", stage: raw.stage as Extract<SeoSpecialistAction, { type: "open_stage" }>["stage"] }
      : null
  }
  if (raw.type === "create_suggestion") {
    if (typeof raw.request !== "string" || !raw.request.trim()) return null
    const scope = raw.scope === "page" ? "page" : "site"
    const pagePath = typeof raw.pagePath === "string" && raw.pagePath.trim() ? raw.pagePath.trim() : undefined
    return { type: "create_suggestion", scope, ...(pagePath ? { pagePath } : {}), request: raw.request.slice(0, 2_000) }
  }
  if (raw.type === "copy_fix") {
    return typeof raw.text === "string" && raw.text.trim() ? { type: "copy_fix", text: raw.text.slice(0, 20_000) } : null
  }
  return null
}

/** Split the reply into what the founder reads and what the page executes. An
 * unknown or malformed block is dropped, never rendered as raw JSON. */
export function parseSpecialistActions(reply: string): { text: string; actions: SeoSpecialistAction[] } {
  const actions: SeoSpecialistAction[] = []
  const text = reply
    .replace(ACTION_FENCE, (_match, body: string) => {
      try {
        const parsed = toAction(JSON.parse(body))
        if (parsed) actions.push(parsed)
      } catch {
        // A half-written block is not an instruction.
      }
      return ""
    })
    .replace(/\n{3,}/g, "\n\n")
    .trim()
  return { text, actions }
}
