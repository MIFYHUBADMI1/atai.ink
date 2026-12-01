import "server-only"

/**
 * SEO audit credit accounting (Phase 3 — W2).
 *
 * Reuses the EXISTING double-entry credit service exactly like the Collaborate
 * workspace does (`lib/analysis/collaborate-credits.ts`) — no new billing
 * system, no new balance fields. Charges are taken only when a real crawl is
 * about to run, never on page view, and are refunded on failure. Ledger entries
 * carry `referenceType: "project"` so the Growth Overview's existing
 * project-credit metric already accounts for them with no change.
 */

import { consumeCredits, grantCredits, getAvailableCredits } from "@/lib/billing/credit-service"
import { getSeoAuditCosts } from "@/lib/billing/runtime-config"
import { cryptoId } from "@/lib/store/store"
import { logger } from "@/lib/logging/logger"

/**
 * Credit cost for one bounded SEO audit — the technical crawl plus the AI
 * report. It is admin data (`/admin/billing/configuration` → "SEO & site
 * analysis"), defaulting to 1,500 so the full connected-business process is
 * 1,600 (40 reading + 60 assessment + 1,500 audit). A cost of 0 makes the
 * feature free and skips the ledger entirely.
 */
export async function getSeoAuditCost(): Promise<number> {
  return (await getSeoAuditCosts()).auditCost
}

/**
 * The audit's two paid steps. The crawl is 60% of the audit price and the AI
 * report is 40%; an admin repricing moves both without a code change.
 */
export function seoAuditStepCosts(auditCost: number): { crawlCost: number; analysisCost: number } {
  const total = Math.max(0, Math.round(auditCost))
  const crawlCost = Math.round(total * 0.6)
  return { crawlCost, analysisCost: total - crawlCost }
}

export async function getSeoAuditAffordability(userId: string): Promise<{
  cost: number
  crawlCost: number
  analysisCost: number
  available: number
  affordable: boolean
}> {
  const cost = await getSeoAuditCost()
  const { crawlCost, analysisCost } = seoAuditStepCosts(cost)
  const available = await getAvailableCredits(userId)
  return { cost, crawlCost, analysisCost, available, affordable: cost <= 0 || available >= cost }
}

/** The AI report is the only step a report-only retry buys. */
export async function getSeoAnalysisAffordability(userId: string): Promise<{
  analysisCost: number
  available: number
  affordable: boolean
}> {
  const { analysisCost } = seoAuditStepCosts(await getSeoAuditCost())
  const available = await getAvailableCredits(userId)
  return { analysisCost, available, affordable: analysisCost <= 0 || available >= analysisCost }
}

/**
 * Charge for one audit. Returns false when the user cannot afford it — the
 * caller must respond INSUFFICIENT_CREDITS and not run the crawl.
 *
 * `intentKey` (Phase 3 — Workstream C): a STABLE server-side identifier for
 * this logical operation (e.g. the approved cofounder pending-action id, or a
 * validated client intent key scoped to this user+project). When present it
 * becomes the ledger idempotency key (`seo_${intentKey}`) so a retried
 * execution of the SAME operation cannot double-charge; when absent the charge
 * falls back to a fresh random key (current behavior — a brand-new audit run
 * by a different request must stay distinguishable). Same discipline as
 * `chargeStudioCredits`. NEVER derived from a raw client guess alone.
 */
export async function chargeSeoAuditCredits(userId: string, projectId: string, intentKey?: string): Promise<boolean> {
  const amount = await getSeoAuditCost()
  if (amount <= 0) {
    logger.info("credits.seo", "charge skipped (zero cost configured)", { userId, projectId })
    return true
  }
  const available = await getAvailableCredits(userId)
  if (available < amount) {
    logger.warn("credits.seo", "insufficient credits", { userId, amount, available })
    return false
  }
  const result = await consumeCredits({
    userId,
    amount,
    transactionType: "ai_collaboration",
    idempotencyKey: intentKey ? `seo_${intentKey}` : cryptoId(),
    referenceType: "project",
    referenceId: projectId,
    // First-class project attribution (Phase 2) — server-validated project
    // from the session/ownership boundary, never a client guess.
    projectId,
    metadata: { reason: "SEO visibility audit", feature: "seo_audit" },
  })
  if (!result.success) {
    logger.warn("credits.seo", "consume failed", { userId, amount })
    return false
  }
  logger.info("credits.seo", "charged", { userId, projectId, amount })
  return true
}

/**
 * Charge only the AI report share for a report-only retry. The crawl already
 * ran and was paid for; a retry must not buy it again.
 */
export async function chargeSeoAnalysisCredits(
  userId: string,
  projectId: string,
  intentKey?: string,
): Promise<boolean> {
  const { analysisCost } = seoAuditStepCosts(await getSeoAuditCost())
  if (analysisCost <= 0) return true
  const available = await getAvailableCredits(userId)
  if (available < analysisCost) {
    logger.warn("credits.seo", "insufficient credits for report retry", { userId, amount: analysisCost, available })
    return false
  }
  const result = await consumeCredits({
    userId,
    amount: analysisCost,
    transactionType: "ai_collaboration",
    idempotencyKey: intentKey ? `seo_${intentKey}_analysis` : `seo_analysis_${cryptoId()}`,
    referenceType: "project",
    referenceId: projectId,
    projectId,
    metadata: { reason: "SEO AI report retry", feature: "seo_audit" },
  })
  if (!result.success) {
    logger.warn("credits.seo", "report retry consume failed", { userId, amount: analysisCost })
    return false
  }
  logger.info("credits.seo", "report retry charged", { userId, projectId, amount: analysisCost })
  return true
}

/** Outcome of a refund attempt, recorded on the failed audit so history is
 * truthful about whether credits actually came back. */
export type SeoRefundOutcome = "refunded" | "not_charged" | "failed"

/**
 * Refund only the AI report share of a completed audit when the model did not
 * produce a report (unconfigured, no findings, or a failed call). The crawl
 * still happened, so its share is kept. Idempotency is per intent so a retried
 * request cannot refund the same report twice.
 */
export async function refundSeoAuditAnalysisCredits(
  userId: string,
  projectId: string,
  amount: number,
  intentKey?: string,
): Promise<SeoRefundOutcome> {
  if (amount <= 0) return "not_charged"
  try {
    await grantCredits({
      userId,
      creditType: "permanent",
      amount,
      transactionType: "other_reversal",
      idempotencyKey: intentKey ? `seo_${intentKey}_analysis_refund` : `seo_analysis_refund_${cryptoId()}`,
      referenceType: "project",
      referenceId: projectId,
      projectId,
      metadata: { reason: "SEO report was not produced — report share refunded", feature: "seo_audit" },
    })
    logger.info("credits.seo", "report share refunded", { userId, projectId, amount })
    return "refunded"
  } catch (e) {
    logger.warn("credits.seo", "report share refund failed", {
      userId,
      projectId,
      message: e instanceof Error ? e.message : String(e),
    })
    return "failed"
  }
}

/**
 * Best-effort refund after a charged crawl failed. Never throws — a failed
 * refund must not mask the original crawl error — but it REPORTS the outcome
 * so the caller can record it on the failed audit.
 *
 * `amount` is what was actually charged: an admin repricing between charge and
 * refund must not refund the new price.
 *
 * `intentKey` — pass the SAME stable identifier used to charge and the refund
 * key becomes deterministic (`seo_${intentKey}_refund`), so a retried failure
 * path cannot double-refund. Without it the refund keeps a fresh random key
 * (one refund per call), which is safe for non-retried REST flows.
 */
export async function refundSeoAuditCredits(
  userId: string,
  projectId: string,
  amount: number,
  intentKey?: string,
): Promise<SeoRefundOutcome> {
  if (amount <= 0) return "not_charged"
  try {
    await grantCredits({
      userId,
      creditType: "permanent",
      amount,
      transactionType: "other_reversal",
      idempotencyKey: intentKey ? `seo_${intentKey}_refund` : `seo_refund_${cryptoId()}`,
      referenceType: "project",
      referenceId: projectId,
      // First-class project attribution (Phase 2) — mirrors the charge.
      projectId,
      metadata: { reason: "SEO audit failed — automatic refund", feature: "seo_audit" },
    })
    logger.info("credits.seo", "refunded after failure", { userId, projectId, amount })
    return "refunded"
  } catch (e) {
    logger.warn("credits.seo", "refund failed", {
      userId,
      projectId,
      message: e instanceof Error ? e.message : String(e),
    })
    return "failed"
  }
}
