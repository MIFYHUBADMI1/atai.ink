import { requireUser } from "@/lib/auth/session"
import { checkRateLimit } from "@/lib/auth/rate-limit"
import { fail, handleRouteError, ok } from "@/lib/api/respond"
import { store } from "@/lib/store/store"
import { checkProjectOwnership } from "@/lib/runtime/ownership"
import { authorizeSeo, entitlementDenial } from "@/lib/billing/entitlements/require"
import { isSeoAuditEnabledForUser } from "@/lib/marketing/feature-flags"
import { isFirecrawlConfigured } from "@/lib/integrations/firecrawl/client"
import { getLatestSeoAudit } from "@/lib/marketing/seo/service"
import { runSeoAuditRequest, runSeoReportRequest } from "@/lib/marketing/seo/request"
import { z } from "zod"

/**
 * SEO visibility audit endpoint (Phase 3 — W2).
 *
 * Session-authenticated, ownership-gated (fail-closed, uniform 404), rate
 * limited, and credit-charged only for a real crawl. The audited URL is always
 * the project's OWN recorded production URL — the client cannot pass a URL to
 * audit, which closes the SSRF/abuse vector by design. GET returns the most
 * recent stored audit (read-only, free).
 */

const BodySchema = z
  .object({
    // Phase 3 (Workstream C): optional client INTENT id. It is only an
    // idempotency identity — never authorization — and the ledger key derived
    // from it is scoped by the authenticated user + this project, so one
    // client can neither collide with nor replay another's charge.
    requestId: z.string().max(128).optional(),
    action: z.enum(["audit", "report"]).optional(),
    auditId: z.string().max(128).optional(),
  })
  .strip()

/**
 * GET /api/projects/:id/seo-audit — latest audit for display (no cost).
 */
export const maxDuration = 300

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser()
    const { id } = await params
    const ownership = await checkProjectOwnership(user.id, id)
    if (!ownership.ok) return fail("UNAUTHORIZED_PROJECT_ACCESS", "We couldn't find this project.", 404)

    if (!isSeoAuditEnabledForUser(user.id, user.featurePreferences)) {
      return ok({ enabled: false, latest: null })
    }
    const latest = await getLatestSeoAudit(id)
    return ok({
      enabled: true,
      latest: latest
        ? {
            id: latest.id,
            url: latest.url,
            status: latest.status,
            score: latest.score,
            auditScore: latest.auditScore ?? null,
            pagesCrawled: latest.pagesCrawled,
            findings: latest.findings,
            recommendations: latest.recommendations ?? [],
            recommendationsMeta: latest.recommendationsMeta ?? null,
            searchVisibility: latest.searchVisibility ?? null,
            refund: latest.refund ?? null,
            error: latest.error ?? null,
            fromCache: latest.fromCache,
            createdAt: latest.createdAt,
          }
        : null,
    })
  } catch (e) {
    return handleRouteError("api.projects.seoAudit.get", e)
  }
}

/**
 * POST /api/projects/:id/seo-audit — run a fresh audit (charges credits).
 */
import { withAiProtection } from "@/lib/api/ai-protection"

export const POST = withAiProtection("analysis", post)

async function post(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser()
    const { id } = await params

    const ownership = await checkProjectOwnership(user.id, id)
    if (!ownership.ok) return fail("UNAUTHORIZED_PROJECT_ACCESS", "We couldn't find this project.", 404)

    if (!isSeoAuditEnabledForUser(user.id, user.featurePreferences)) {
      return fail("FEATURE_DISABLED", "SEO visibility audits are switched off. Turn them on in Settings → Feature switches.", 403)
    }

    const project = await store.getProject(id)
    if (!project) return fail("UNAUTHORIZED_PROJECT_ACCESS", "We couldn't find this project.", 404)

    // The plan gates the feature; the audit charge is checked separately.
    const seoDenied = entitlementDenial(await authorizeSeo(user.id))
    if (seoDenied) return fail(seoDenied.code, seoDenied.message, 402)

    const parsed = BodySchema.safeParse(await req.json().catch(() => ({})))
    if (!parsed.success) return fail("VALIDATION", "Invalid request.", 422)

    if (parsed.data.action === "report") {
      await checkRateLimit({ action: "seo_report_run", identifier: user.id, limit: 10, windowMs: 60 * 60 * 1000 })
      const auditId = parsed.data.auditId ?? (await getLatestSeoAudit(id))?.id
      if (!auditId) {
        return fail("NOT_FOUND", "Run the deep audit first — there is no saved crawl to write a report from.", 404)
      }
      return await runSeoReportRequest({
        userId: user.id,
        projectId: id,
        auditId,
        projectName: project.name,
        ...(parsed.data.requestId ? { requestId: parsed.data.requestId } : {}),
        logTag: "api.projects.seoAudit.report",
      })
    }

    await checkRateLimit({ action: "seo_audit_run", identifier: user.id, limit: 10, windowMs: 60 * 60 * 1000 })

    if (!isFirecrawlConfigured()) {
      return fail("FIRECRAWL_UNAVAILABLE", "The website analyzer isn't connected right now.", 503)
    }

    const url = project.deployment?.status === "success" ? project.deployment?.productionUrl : undefined
    if (!url) return fail("NOT_DEPLOYED", "This project has no live deployment to audit yet.", 400)

    return await runSeoAuditRequest({
      userId: user.id,
      projectId: id,
      projectName: project.name,
      url,
      ...(parsed.data.requestId ? { requestId: parsed.data.requestId } : {}),
      logTag: "api.projects.seoAudit.post",
    })
  } catch (e) {
    return handleRouteError("api.projects.seoAudit.post", e)
  }
}
