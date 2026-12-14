import "server-only"

import { fail, failInsufficientCredits, handleRouteError, ok } from "@/lib/api/respond"
import { scopedIntentKey } from "@/lib/billing/operation-identity"
import { notifyAgentEvent } from "@/lib/agents/triggers"
import { getAvailableCredits } from "@/lib/billing/credit-service"
import {
  chargeSeoAnalysisCredits,
  chargeSeoAuditCredits,
  getSeoAnalysisAffordability,
  getSeoAuditAffordability,
  refundSeoAuditAnalysisCredits,
  refundSeoAuditCredits,
} from "./credits"
import { getSeoAuditById, markSeoAuditRefund, markSeoAuditReportRefund, regenerateSeoAnalysis, runSeoAudit } from "./service"
import { logger } from "@/lib/logging/logger"
import { isSeoRecommendationConfigured, type SeoAnalysisContext } from "./recommendations"

/**
 * One charged SEO audit request: price → charge → crawl → refund on failure.
 *
 * Both the build route and the business route call this, so the money path
 * exists once. The caller has already resolved and authorised the target URL;
 * this function never resolves a URL itself.
 */
export async function runSeoAuditRequest(input: {
  userId: string
  projectId: string
  projectName: string
  /** Already authorised: the project's deployment URL or the proved hostname. */
  url: string
  requestId?: string
  analysisContext?: SeoAnalysisContext
  logTag: string
}): Promise<Response> {
  const { userId, projectId } = input
  let charged = false
  let chargedAmount = 0
  let failedAuditId: string | null = null
  let intentKey: string | undefined

  try {
    // Stable operation identity when the client supplies one; otherwise the
    // per-attempt behaviour is preserved.
    intentKey = scopedIntentKey(input.requestId, { userId, operation: "seo_audit", projectId })

    const { cost, analysisCost, available, affordable } = await getSeoAuditAffordability(userId)
    if (!affordable) {
      return failInsufficientCredits({
        required: cost,
        available,
        message: `This audit costs ${cost} credits and you have ${available}.`,
        meta: { auditCost: cost, analysisCost },
      })
    }

    charged = await chargeSeoAuditCredits(userId, projectId, intentKey)
    if (!charged) {
      return failInsufficientCredits({
        required: cost,
        available,
        message: "You don't have enough credits for this audit.",
      })
    }
    chargedAmount = cost

    const outcome = await runSeoAudit({
      userId,
      projectId,
      url: input.url,
      creditsCharged: cost,
      projectName: input.projectName,
      ...(input.analysisContext ? { analysisContext: input.analysisContext } : {}),
      onFailedAuditPersisted: (auditId) => {
        failedAuditId = auditId
      },
    })

    // The crawl ran, so its share is kept. If the model did not produce a
    // report, the report share is returned and recorded on the completed audit.
    const aiDelivered =
      outcome.recommendationsMeta?.status === "generated" ||
      outcome.recommendationsMeta?.status === "raw" ||
      Boolean(outcome.analysis) ||
      Boolean(outcome.analysisRaw)
    let refundedAnalysis = 0
    let reportRefund: "refunded" | "failed" | "not_charged" = "not_charged"
    if (!aiDelivered && analysisCost > 0) {
      reportRefund = await refundSeoAuditAnalysisCredits(userId, projectId, analysisCost, intentKey)
      if (reportRefund === "refunded") refundedAnalysis = analysisCost
      await markSeoAuditReportRefund(projectId, outcome.auditId, reportRefund, analysisCost)
    }

    await notifyAgentEvent({
      userId,
      projectId,
      type: "seo_audit_completed",
      payload: { auditId: outcome.auditId, score: outcome.score ?? null, url: outcome.url },
    })

    const availableAfter = await getAvailableCredits(userId).catch(() => null)
    return ok({
      auditId: outcome.auditId,
      url: outcome.url,
      score: outcome.score,
      auditScore: outcome.auditScore,
      pagesCrawled: outcome.pagesCrawled,
      findings: outcome.findings,
      recommendations: outcome.recommendations,
      recommendationsMeta: outcome.recommendationsMeta,
      analysis: outcome.analysis ?? null,
      analysisRaw: outcome.analysisRaw ?? null,
      analysisParseIssue: outcome.analysisParseIssue ?? null,
      searchVisibility: outcome.searchVisibility,
      completedAt: outcome.completedAt,
      creditsCharged: cost - refundedAnalysis,
      auditCost: cost,
      analysisCost,
      reportRefund,
      availableAfter,
    })
  } catch (e) {
    if (charged) {
      // Reverse exactly what was charged, then record the real outcome on the
      // failed history row (if it was stored) so the history is truthful.
      const refundStatus = await refundSeoAuditCredits(userId, projectId, chargedAmount, intentKey)
      if (failedAuditId) {
        await markSeoAuditRefund(projectId, failedAuditId, refundStatus, chargedAmount)
      }
    }
    return handleRouteError(input.logTag, e)
  }
}

/**
 * Write ONLY the AI report for an audit whose crawl already completed. This is
 * the recovery path for "crawl complete, AI report missing": it reuses the
 * stored findings, score and search sample, charges only the report share, and
 * never fetches the website again.
 */
export async function runSeoReportRequest(input: {
  userId: string
  projectId: string
  auditId: string
  projectName: string
  analysisContext?: SeoAnalysisContext
  requestId?: string
  logTag: string
}): Promise<Response> {
  const { userId, projectId, auditId } = input
  try {
    const audit = await getSeoAuditById(projectId, auditId)
    if (!audit) return fail("NOT_FOUND", "That SEO audit could not be found. Run the deep audit first.", 404)
    if (audit.status !== "completed") {
      return fail("VALIDATION", "The technical crawl must finish before the AI report can be written.", 409)
    }

    const availableNow = await getAvailableCredits(userId).catch(() => null)
    if (audit.analysis || audit.analysisRaw) {
      return ok({
        auditId: audit.id,
        analysis: audit.analysis ?? null,
        analysisRaw: audit.analysisRaw ?? null,
        analysisParseIssue: audit.analysisParseIssue ?? null,
        recommendations: audit.recommendations ?? [],
        recommendationsMeta: audit.recommendationsMeta ?? null,
        reportRefund: "not_charged",
        analysisCost: 0,
        creditsCharged: 0,
        availableAfter: availableNow,
        reused: true,
      })
    }
    if (!audit.findings.some((finding) => finding.status === "fail")) {
      return ok({
        auditId: audit.id,
        analysis: null,
        recommendations: [],
        recommendationsMeta: { status: "no_findings" },
        reportRefund: "not_charged",
        analysisCost: 0,
        creditsCharged: 0,
        availableAfter: availableNow,
        reused: true,
      })
    }
    if (!isSeoRecommendationConfigured()) {
      return fail("AI_UNAVAILABLE", "The AI report writer isn't connected right now.", 503)
    }

    const { analysisCost, available, affordable } = await getSeoAnalysisAffordability(userId)
    if (!affordable) {
      return failInsufficientCredits({
        required: analysisCost,
        available,
        message: `Writing the AI report costs ${analysisCost} credits and you have ${available}. The crawl is already saved, so only the report step runs.`,
        meta: { analysisCost, reportOnly: true },
      })
    }

    const intentKey = scopedIntentKey(input.requestId, {
      userId,
      operation: "seo_audit_report",
      projectId,
    })
    const charged = await chargeSeoAnalysisCredits(userId, projectId, intentKey)
    if (!charged) {
      return failInsufficientCredits({
        required: analysisCost,
        available,
        message: "You don't have enough credits to write the AI report. The crawl is saved.",
        meta: { analysisCost, reportOnly: true },
      })
    }

    try {
      const outcome = await regenerateSeoAnalysis({
        projectId,
        auditId,
        projectName: input.projectName,
        ...(input.analysisContext ? { analysisContext: input.analysisContext } : {}),
        creditsCharged: analysisCost,
      })
      const availableAfter = await getAvailableCredits(userId).catch(() => null)
      return ok({
        auditId: outcome.auditId,
        analysis: outcome.analysis ?? null,
        analysisRaw: outcome.analysisRaw ?? null,
        analysisParseIssue: outcome.analysisParseIssue ?? null,
        recommendations: outcome.recommendations,
        recommendationsMeta: outcome.recommendationsMeta,
        reportRefund: "not_charged",
        analysisCost,
        creditsCharged: analysisCost,
        availableAfter,
        reused: outcome.alreadyGenerated,
      })
    } catch (error) {
      await refundSeoAuditAnalysisCredits(userId, projectId, analysisCost, intentKey)
      logger.warn("marketing.seo.request", "report retry failed", {
        projectId,
        auditId,
        message: error instanceof Error ? error.message.slice(0, 240) : String(error),
      })
      return handleRouteError(input.logTag, error)
    }
  } catch (error) {
    return handleRouteError(input.logTag, error)
  }
}
