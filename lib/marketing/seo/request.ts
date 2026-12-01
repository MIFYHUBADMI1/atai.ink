import "server-only"

import { failInsufficientCredits, handleRouteError, ok } from "@/lib/api/respond"
import { scopedIntentKey } from "@/lib/billing/operation-identity"
import { getAvailableCredits } from "@/lib/billing/credit-service"
import {
  chargeSeoAuditCredits,
  getSeoAuditAffordability,
  refundSeoAuditAnalysisCredits,
  refundSeoAuditCredits,
} from "./credits"
import { markSeoAuditRefund, markSeoAuditReportRefund, runSeoAudit } from "./service"
import type { SeoAnalysisContext } from "./recommendations"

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
      outcome.recommendationsMeta?.status === "generated" || Boolean(outcome.analysis)
    let refundedAnalysis = 0
    let reportRefund: "refunded" | "failed" | "not_charged" = "not_charged"
    if (!aiDelivered && analysisCost > 0) {
      reportRefund = await refundSeoAuditAnalysisCredits(userId, projectId, analysisCost, intentKey)
      if (reportRefund === "refunded") refundedAnalysis = analysisCost
      await markSeoAuditReportRefund(projectId, outcome.auditId, reportRefund, analysisCost)
    }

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
