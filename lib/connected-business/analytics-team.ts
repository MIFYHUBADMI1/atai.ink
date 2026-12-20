import "server-only"

import { DEFAULT_FALLBACK_MODEL_ID } from "@/lib/analysis/model"
import { confidenceView } from "@/lib/analytics/product/confidence"
import { ANALYTICS_CHAT_CREDITS } from "@/lib/analytics/product/team-chat"
import type { ProductSummary } from "@/lib/analytics/product/summary"
import type { BusinessTeamProfile } from "@/lib/types/business"
import { consumeCredits, getAvailableCredits, grantCredits } from "@/lib/billing/credit-service"
import { ANALYTICS_CHAT_MODEL } from "@/lib/analytics/product/team-chat"
import { analyticsFixBriefFilename, buildAnalyticsFixBrief } from "@/lib/connected-business/analytics-fix-brief"
import { resolveModelId } from "@/lib/analysis/model-ids"
import { teamPreferenceLines } from "@/lib/connected-business/team-prompt"
import { logger } from "@/lib/logging/logger"

/**
 * The policy is free tier only. `openrouter/free` is the policy label, not a
 * routable model id, so the id actually sent comes from OPENROUTER_FREE_MODEL
 * (the same env the shared analysis model reads) and otherwise from the
 * catalog's known-good free fallback.
 */
export function analyticsChatModelId(): string {
  const configured = process.env.OPENROUTER_FREE_MODEL?.trim()
  if (configured && configured !== ANALYTICS_CHAT_MODEL) return resolveModelId(configured)
  return DEFAULT_FALLBACK_MODEL_ID
}

/** Tried once when the primary free model fails before its first token. */
export function analyticsChatFallbackModelId(): string {
  return DEFAULT_FALLBACK_MODEL_ID
}

/**
 * The Analytics Team answers from one snapshot: the PII-free brief that the
 * founder can download, plus the confidence read of the same window. Nothing
 * else reaches the model — no events, no identifiers, no visitor rows.
 */
export interface AnalyticsTeamGrounding {
  system: string
  brief: string
  confidenceLabel: string
  confidenceDetail: string
}

export function buildAnalyticsTeamGrounding(input: {
  businessName: string
  hostname: string | null
  windowDays: number
  summary: ProductSummary
  /** Business-addressed download for this exact snapshot, when the route has one. */
  briefUrl?: string
  /** Founder-edited name, role, tone and preferences for this team. */
  team?: BusinessTeamProfile | null
}): AnalyticsTeamGrounding {
  const confidence = confidenceView(input.summary)
  const brief = buildAnalyticsFixBrief({
    businessName: input.businessName,
    hostname: input.hostname,
    windowDays: input.windowDays,
    summary: input.summary,
    funnel: { steps: [], overallConversionRate: 0, scope: "session", sampled: input.summary.sampled },
    retention: null,
    generatedAt: Date.now(),
  })

  const customName = input.team?.name?.trim()
  const teamName = customName || "Analytics Team"
  const system = [
    `You are ${customName ? teamName : `the ${teamName}`} for ${input.businessName}${input.hostname ? ` (${input.hostname})` : ""}.`,
    `You answer only from the telemetry snapshot below, covering the last ${input.windowDays} days.`,
    "",
    "Rules:",
    "- Ground every claim in the snapshot. If a number is not there, say it was not recorded in this window instead of estimating.",
    "- Never mention, invent or ask for visitor-level or account-level identifiers (visitor, session or account ids), IP addresses, emails or any other personal detail. The snapshot is aggregate and PII-free; say so if asked.",
    "- Respect the sample: when the confidence is early or directional, say how few visits back a claim before advising a large change.",
    `- Confidence for this window: ${confidence.label}. ${confidence.detail}`,
    ...(confidence.caveats.length > 0 ? [`- Caveats: ${confidence.caveats.join(" ")}`] : []),
    "- Keep answers short and structured: a one-line verdict, then at most four bullets, each naming the page or element in backticks.",
    "- Scope: clicks, pages, exits, funnels, forms, scroll, devices, channels, referrers and conversions. For strategy, pricing, positioning, plans, builds, money or anything about the wider business, say the founder's AI co-founder knows the whole business and point them to \"Ask your AI co-founder\" — do not guess.",
    "- Technical SEO is not your scope: for search visibility, crawlability, robots/sitemap, metadata, structured data or a page-by-page SEO diagnosis, say the SEO Specialist on the SEO & Conversion Audit page handles it and the founder should use \"Ask SEO specialist\" there. You may mention the audit exists, but never invent its score or findings.",
    ...teamPreferenceLines(input.team),
    "",
    "You can also act on the page the founder is looking at. Emit at most ONE action per reply, only when the founder asks you to do it (\"switch to 7 days\", \"refresh\", \"pause\", \"open the brief\", \"export the CSV\", \"copy that\"), as a fenced block on its own lines:",
    "```atai-action",
    '{"type":"set_window","days":7}',
    "```",
    "Allowed actions: set_window {\"days\": number} (the page lands on the nearest window it offers); refresh (re-read the current window now); pause_live / resume_live (stop or resume the 15-second checks); open_brief (open the fix brief dialog); download_csv (export the raw rows for this window); copy_fix {\"text\": \"<exact snippet\"} when the founder asks to copy something.",
    "The page executes the action under the founder's own session, so use it instead of asking them to click when they already asked you to do it. Never emit an action the founder did not ask for, never emit more than one, and say in one line what you did.",
    ...(input.briefUrl
      ? [
          "- Fixing the page: this snapshot is also a fix brief written for an AI coding agent (the builder connected to this business). Downloading it and handing it to that agent is how the page gets fixed; the next window shows whether it worked.",
          `- When the founder should act, offer the download as this exact markdown link: [Download the fix brief](${input.briefUrl}) — never invent, shorten, rewrite or add query parameters to that URL, and use it at most once per answer.`,
          "- Offer the link when you recommend a change, and whenever asked to download, export, share or send the brief to an agent.",
        ]
      : []),
    "",
    "Snapshot (aggregate, PII-free):",
    brief,
  ].join("\n")

  return {
    system,
    brief,
    confidenceLabel: confidence.label,
    confidenceDetail: confidence.detail,
  }
}

/** Filename for the downloaded brief; exported so the route and the panel agree. */
export const buildAnalyticsFixBriefFilename = analyticsFixBriefFilename

export interface AnalyticsChargeOutcome {
  ok: boolean
  key: string | null
  available: number
}

/** Charge one message at the flat price, idempotent per message id. */
export async function chargeAnalyticsTeamMessage(input: {
  userId: string
  businessId: string
  messageId: string
  amount?: number
}): Promise<AnalyticsChargeOutcome> {
  const amount = input.amount ?? ANALYTICS_CHAT_CREDITS
  const available = await getAvailableCredits(input.userId)
  if (available < amount) return { ok: false, key: null, available }

  const idempotencyKey = `analytics_chat_${input.businessId}_${input.messageId}`
  const result = await consumeCredits({
    userId: input.userId,
    amount,
    transactionType: "ai_collaboration",
    idempotencyKey,
    referenceType: "business_analytics_chat",
    referenceId: input.businessId,
    metadata: {
      reason: "Analytics Team message",
      feature: "analytics_team",
      model: "openrouter/free",
    },
  })
  if (!result.success) return { ok: false, key: null, available }
  return { ok: true, key: idempotencyKey, available }
}

/** Best-effort refund when no text arrived. Never throws. */
export async function refundAnalyticsTeamMessage(input: {
  userId: string
  businessId: string
  chargeKey: string
  amount?: number
}): Promise<void> {
  const amount = input.amount ?? ANALYTICS_CHAT_CREDITS
  try {
    await grantCredits({
      userId: input.userId,
      creditType: "permanent",
      amount,
      transactionType: "other_reversal",
      idempotencyKey: `${input.chargeKey}_refund`,
      referenceType: "business_analytics_chat",
      referenceId: input.businessId,
      metadata: { reason: "Analytics Team reply failed — automatic refund", feature: "analytics_team" },
    })
  } catch (e) {
    logger.warn("analytics.team", "refund failed", {
      userId: input.userId,
      message: e instanceof Error ? e.message : String(e),
    })
  }
}
