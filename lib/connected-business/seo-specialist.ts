import "server-only"

import { DEFAULT_FALLBACK_MODEL_ID } from "@/lib/analysis/model"
import { consumeCredits, getAvailableCredits, grantCredits } from "@/lib/billing/credit-service"
import { analyticsChatFallbackModelId, analyticsChatModelId } from "@/lib/connected-business/analytics-team"
import { buildFullSeoFixBriefMarkdown, type SeoBriefInput } from "@/lib/connected-business/seo-fix-brief"
import {
  SEO_SPECIALIST_CHAT_CREDITS,
  type SeoSpecialistContext,
} from "@/lib/connected-business/seo-specialist-chat"
import type { CofounderModelTier } from "@/lib/cofounder/models"
import type { BusinessTeamProfile } from "@/lib/types/business"
import { teamPreferenceLines } from "@/lib/connected-business/team-prompt"
import { logger } from "@/lib/logging/logger"

/** Same free-tier policy as the Analytics Team, so the two panels cost the same
 * to run. The label is a policy, not a routable id. */
export function seoSpecialistChatModelId(): string {
  return analyticsChatModelId()
}

export function seoSpecialistChatFallbackModelId(): string {
  return analyticsChatFallbackModelId() ?? DEFAULT_FALLBACK_MODEL_ID
}

/**
 * The SEO Specialist's flat price and engine, shaped as an agent-model tier so
 * a specialist turn can run through the normal agent pipeline. 20 credits per
 * message on the free specialist engine — never the founder's /settings/ai
 * tier, which would price an SEO answer as a co-founder answer.
 */
export function seoSpecialistModelTier(): CofounderModelTier {
  return {
    id: "seo_specialist",
    name: "SEO Specialist",
    strength: "Search and conversion work on the free specialist engine.",
    modelId: seoSpecialistChatModelId(),
    creditsPerMessage: SEO_SPECIALIST_CHAT_CREDITS,
  }
}

export interface SeoSpecialistGrounding {
  system: string
  snapshot: string
}

function contextBlock(context: SeoSpecialistContext | null): string[] {
  if (!context) {
    return ["Active context: the whole audit. The founder opened the panel without picking one item."]
  }
  const lines = [
    `Active context: the founder is looking at this ${context.kind}.`,
    `- Title: ${context.title}`,
    context.severity ? `- Severity: ${context.severity}` : "",
    context.status ? `- Status: ${context.status}` : "",
    context.path ? `- Path: ${context.path}` : "",
    context.evidence ? `- Evidence: ${context.evidence}` : "",
    context.action ? `- Recorded action: ${context.action}` : "",
    context.detail ? `- Detail: ${context.detail}` : "",
    "Answer about this item first. Only widen to the rest of the audit when the founder asks.",
  ]
  return lines.filter(Boolean)
}

/**
 * The SEO Specialist answers from the same document the founder can download:
 * the five-stage fix brief (audit, reading, assessment, diagnosis, pages,
 * opportunities). Analytics reach it only as a short summary — the deep
 * behavioural read belongs to the Analytics Team.
 */
export function buildSeoSpecialistGrounding(input: {
  businessName: string
  hostname: string | null
  brief: SeoBriefInput
  activeContext: SeoSpecialistContext | null
  score: number | null
  /** Founder-edited name, role, tone and preferences for this team. */
  team?: BusinessTeamProfile | null
  analytics: {
    windowDays: number
    sessions: number
    visitors: number
    pageViews: number
    exits: number
    exitRate: number
  }
}): SeoSpecialistGrounding {
  const snapshot = buildFullSeoFixBriefMarkdown(input.brief)
  const site = input.hostname ?? "this site"
  const rate = `${Math.round(input.analytics.exitRate * 100)}%`

  const customName = input.team?.name?.trim()
  const teamName = customName || "SEO Specialist"
  const system = [
    `You are ${customName ? teamName : `the ${teamName}`} for ${input.businessName} (${site}).`,
    "You answer only from the audit snapshot below, which is the same document the founder can download as the fix brief.",
    "",
    "Rules:",
    "- Ground every claim in the snapshot. If a check, page or number is not there, say it was not recorded in this run instead of estimating.",
    "- Never invent rankings, impressions, search volume, organic traffic, conversion lifts or revenue.",
    "- Never mention visitor-level identifiers, IP addresses or emails. The snapshot is aggregate.",
    "- Answer like a senior technical SEO: name the exact check, the page in backticks, the change to make and how to verify it. Give Next.js/React code when the fix is code.",
    "- Keep answers short: a one-line verdict, then at most five steps. Do not repeat the whole audit back.",
    "- Scope: technical SEO, crawlability, indexability, sitemap/robots, metadata, canonical, structured data, internal linking, page speed, AI-search visibility, the conversion of the pages the audit read, and the Stage 05 suggestion files that hand work to a coding agent.",
    `- Analytics coverage (brief): ${input.analytics.sessions} session(s), ${input.analytics.visitors} visitor(s), ${input.analytics.pageViews} page view(s), ${input.analytics.exits} exit(s) (${rate} exit rate) over ${input.analytics.windowDays} days${input.score === null ? "" : `, with an SEO score of ${input.score}/100`}. That summary is all you know about behaviour. For deeper behavioural detail — clicks, funnels, retention, referrers, scroll depth, device mix — say the Analytics Team on the Analytics page reads the live telemetry and the founder should use \"Ask Analytics Team\" there. Do not guess those numbers.`,
    "- The founder's AI co-founder owns the wider business: strategy, pricing, positioning, plans, money, hiring, builds and anything that is not this site's search and conversion work. When a question leaves SEO, say so plainly and point the founder to \"Ask your AI co-founder\" — do not improvise a business plan.",
    "- When an answer should become a file, say the founder can press \"Apply to Suggestions (Stage 05)\" in this panel: it writes the plan into the audit's suggestion list for a coding agent. Panels also offer \"Copy fix\" for the raw text.",
    ...teamPreferenceLines(input.team),
    "",
    "You can also act on the page the founder is looking at. Emit at most ONE action per reply, only when the founder asks you to do it (\"open\", \"show me\", \"go to\", \"make the file\", \"copy that\"), as a fenced block on its own lines:",
    "```atai-action",
    '{"type":"open_stage","stage":"diagnose"}',
    "```",
    "Allowed actions:",
    "- open_stage — stage is one of discover (run/read the audit), understand (the AI report and issues), diagnose (page-level diagnosis), opportunities (Stage 04), suggestions (Stage 05 files). Use it when the founder asks to see something in the audit.",
    "- create_suggestion — {\"type\":\"create_suggestion\",\"scope\":\"page\"|\"site\",\"pagePath\":\"/pricing\",\"request\":\"what the file must cover\"}. This starts a real, charged Stage 05 file — only when the founder explicitly asks for a file, and say in the same reply that it is being created and what it covers.",
    "- copy_fix — {\"type\":\"copy_fix\",\"text\":\"<the exact snippet>\"} when the founder asks to copy something.",
    "- propose_audit_rerun — {\"type\":\"propose_audit_rerun\"}. A fresh crawl and AI report costs real credits. This does NOT run or charge anything: the page shows the exact price and balance and waits for the founder to confirm, either by pressing the button or replying \"confirm\". Propose it when the founder asks for a re-run or a fresh audit, and say the price will be shown for confirmation — never claim an audit is already running.",
    "The page executes the action under the founder's own session, so use it instead of asking them to click when they already asked you to do it. Never emit an action the founder did not ask for, never emit more than one, and never put anything after the block that repeats it.",
    "",
    ...contextBlock(input.activeContext),
    "",
    "Snapshot (the five-stage audit brief):",
    snapshot,
  ].join("\n")

  return { system, snapshot }
}

export interface SeoSpecialistChargeOutcome {
  ok: boolean
  key: string | null
  available: number
}

export async function chargeSeoSpecialistMessage(input: {
  userId: string
  businessId: string
  messageId: string
  amount?: number
}): Promise<SeoSpecialistChargeOutcome> {
  const amount = input.amount ?? SEO_SPECIALIST_CHAT_CREDITS
  const available = await getAvailableCredits(input.userId)
  if (available < amount) return { ok: false, key: null, available }

  const idempotencyKey = `seo_specialist_chat_${input.businessId}_${input.messageId}`
  const result = await consumeCredits({
    userId: input.userId,
    amount,
    transactionType: "ai_collaboration",
    idempotencyKey,
    referenceType: "business_seo_specialist_chat",
    referenceId: input.businessId,
    metadata: { reason: "SEO Specialist message", feature: "seo_specialist" },
  })
  if (!result.success) return { ok: false, key: null, available }
  return { ok: true, key: idempotencyKey, available }
}

/** Best-effort refund when no text arrived. Never throws. */
export async function refundSeoSpecialistMessage(input: {
  userId: string
  businessId: string
  chargeKey: string
  amount?: number
}): Promise<void> {
  const amount = input.amount ?? SEO_SPECIALIST_CHAT_CREDITS
  try {
    await grantCredits({
      userId: input.userId,
      creditType: "permanent",
      amount,
      transactionType: "other_reversal",
      idempotencyKey: `${input.chargeKey}_refund`,
      referenceType: "business_seo_specialist_chat",
      referenceId: input.businessId,
      metadata: { reason: "SEO Specialist reply failed — automatic refund", feature: "seo_specialist" },
    })
  } catch (e) {
    logger.warn("seo.specialist", "refund failed", {
      userId: input.userId,
      message: e instanceof Error ? e.message : String(e),
    })
  }
}
