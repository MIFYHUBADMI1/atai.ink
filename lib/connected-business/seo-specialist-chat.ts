import { boundedString, isRecord, parseActionBlocks } from "@/lib/ai/action-protocol"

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
  | { type: "propose_audit_rerun" }
  | { type: "copy_fix"; text: string }

const STAGES = new Set(["discover", "understand", "diagnose", "opportunities", "suggestions"])

function toAction(value: unknown): SeoSpecialistAction | null {
  if (!isRecord(value)) return null
  if (value.type === "open_stage") {
    const stage = boundedString(value.stage, 40)
    return stage && STAGES.has(stage)
      ? { type: "open_stage", stage: stage as Extract<SeoSpecialistAction, { type: "open_stage" }>["stage"] }
      : null
  }
  if (value.type === "create_suggestion") {
    const request = boundedString(value.request, 2_000)
    if (!request) return null
    const pagePath = boundedString(value.pagePath, 300) ?? undefined
    return {
      type: "create_suggestion",
      scope: value.scope === "page" ? "page" : "site",
      ...(pagePath ? { pagePath } : {}),
      request,
    }
  }
  if (value.type === "propose_audit_rerun") {
    // The model may only ASK. Running is a separate, founder-confirmed event
    // the page dispatches itself, so a reply can never spend credits alone.
    return { type: "propose_audit_rerun" }
  }
  if (value.type === "copy_fix") {
    const text = boundedString(value.text, 20_000)
    return text ? { type: "copy_fix", text } : null
  }
  return null
}

/** Split the reply into what the founder reads and what the page executes. */
export function parseSpecialistActions(reply: string): { text: string; actions: SeoSpecialistAction[] } {
  return parseActionBlocks(reply, toAction)
}

/** The page-only events, never accepted from a model reply. */
export type SeoSpecialistPageEvent = { type: "run_audit" }

const CONFIRM = /^(yes|yep|yeah|yup|ok|okay|sure|confirm(ed)?|go ahead|do it|run it|proceed|please do)\b/i
const DECLINE = /^(no|nope|nah|cancel|stop|not now|never mind|don't|do not)\b/i

/** A typed confirmation of a pending paid action. Short and explicit only — a
 * long question that happens to start with "yes" is a question. */
export function isAuditConfirmation(text: string): boolean {
  const value = text.replace(/[.!]+$/, "").trim()
  return value.length > 0 && value.length <= 40 && CONFIRM.test(value)
}

export function isAuditDecline(text: string): boolean {
  const value = text.replace(/[.!]+$/, "").trim()
  return value.length > 0 && value.length <= 40 && DECLINE.test(value)
}
