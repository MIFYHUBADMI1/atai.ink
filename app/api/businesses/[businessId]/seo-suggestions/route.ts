import "server-only"

import { z } from "zod"

import { withAiProtection } from "@/lib/api/ai-protection"
import { fail, failInsufficientCredits, handleRouteError, ok } from "@/lib/api/respond"
import { requireUser } from "@/lib/auth/session"
import { checkRateLimit } from "@/lib/auth/rate-limit"
import { authorizeSeo, entitlementDenial } from "@/lib/billing/entitlements/require"
import { getAvailableCredits } from "@/lib/billing/credit-service"
import { actorOf, requireWorkspace } from "@/lib/business/http"
import { resolveBusinessAnchor } from "@/lib/connected-business/anchor"
import {
  generateSeoSuggestion,
  listSeoSuggestionSummaries,
  requestSeoSuggestion,
} from "@/lib/connected-business/seo-suggestions"
import { SEO_SPECIALIST_CHAT_CREDITS } from "@/lib/connected-business/seo-specialist-chat"
import { keepAlive } from "@/lib/server/keep-alive"

export const runtime = "nodejs"
export const maxDuration = 300

const BodySchema = z
  .object({
    scope: z.enum(["page", "site", "focus", "custom"]),
    pagePath: z.string().min(1).max(500).optional(),
    focus: z.string().min(1).max(120).optional(),
    request: z.string().min(1).max(1_000).optional(),
  })
  .strip()

export async function GET(_req: Request, { params }: { params: Promise<{ businessId: string }> }) {
  try {
    const user = await requireUser()
    await requireWorkspace(user.id, "read")
    const { businessId } = await params
    await resolveBusinessAnchor({ businessId, actor: actorOf(user), permission: "growth.read" })
    return ok({ suggestions: await listSeoSuggestionSummaries(businessId) })
  } catch (error) {
    return handleRouteError("api.businesses.seoSuggestions.get", error)
  }
}

export const POST = withAiProtection("chat", post)

async function post(req: Request, context: { params: Promise<{ businessId: string }> }) {
  try {
    const user = await requireUser()
    await requireWorkspace(user.id, "write")
    const planDenied = entitlementDenial(await authorizeSeo(user.id))
    if (planDenied) return fail("PLAN_LIMIT", planDenied.message, 402)
    await checkRateLimit({
      action: "seo_suggestion_run",
      identifier: user.id,
      limit: 10,
      windowMs: 60 * 60 * 1000,
    })

    const { businessId } = await context.params
    await resolveBusinessAnchor({ businessId, actor: actorOf(user), permission: "growth.publish" })

    const parsed = BodySchema.safeParse(await req.json().catch(() => ({})))
    if (!parsed.success) return fail("VALIDATION", "Check the suggestion request and try again.", 422)

    // Every AI answer on the SEO surface is an SEO Specialist message: a flat
    // 20 credits, whatever the account's chat tier is.
    const available = await getAvailableCredits(user.id)
    if (available < SEO_SPECIALIST_CHAT_CREDITS) {
      return failInsufficientCredits({
        required: SEO_SPECIALIST_CHAT_CREDITS,
        available,
        meta: { kind: "seo_suggestion", feature: "seo_specialist" },
      })
    }

    const result = await requestSeoSuggestion({
      businessId,
      actor: actorOf(user),
      userId: user.id,
      scope: parsed.data.scope,
      ...(parsed.data.pagePath ? { pagePath: parsed.data.pagePath } : {}),
      ...(parsed.data.focus ? { focus: parsed.data.focus } : {}),
      ...(parsed.data.request ? { request: parsed.data.request } : {}),
    })

    if (result.started) keepAlive(generateSeoSuggestion(result.suggestion.id))

    return ok(result)
  } catch (error) {
    return handleRouteError("api.businesses.seoSuggestions.post", error)
  }
}
