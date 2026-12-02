import "server-only"

import { streamText } from "ai"
import type { NextRequest } from "next/server"
import { z } from "zod"

import { withAiProtection } from "@/lib/api/ai-protection"
import { fail, failInsufficientCredits, handleRouteError } from "@/lib/api/respond"
import { ANALYTICS_CHAT_CREDITS, ANALYTICS_CHAT_MODEL } from "@/lib/analytics/product/team-chat"
import { getProductAnalytics } from "@/lib/analytics/product/service"
import { requireUser } from "@/lib/auth/session"
import { checkRateLimit } from "@/lib/auth/rate-limit"
import { actorOf, requireWorkspace } from "@/lib/business/http"
import { getBusiness } from "@/lib/business/service"
import { openRouterChatModel } from "@/lib/analysis/model"
import {
  buildAnalyticsTeamGrounding,
  chargeAnalyticsTeamMessage,
  refundAnalyticsTeamMessage,
} from "@/lib/connected-business/analytics-team"
import { resolveBusinessAnchorProject, verifiedHostnameForBusiness } from "@/lib/connected-business/anchor"
import { logger } from "@/lib/logging/logger"

/**
 * POST /api/businesses/[businessId]/analytics/chat — one Analytics Team reply.
 *
 * The model is pinned server-side to `openrouter/free`; a client-supplied model
 * is ignored (the body schema strips unknown keys and never reads one). Each
 * message costs a flat 20 credits, charged before the stream starts so an
 * insufficient balance is a real 402. Nothing is charged when no text arrives.
 *
 * The system prompt carries only the PII-free brief and confidence read for
 * the requested window — no events and no identifiers reach the model.
 */

export const runtime = "nodejs"
export const maxDuration = 60

const HistorySchema = z
  .object({
    role: z.enum(["user", "assistant"]),
    content: z.string().min(1).max(4000),
  })
  .strip()

const BodySchema = z
  .object({
    messageId: z.string().min(8).max(120),
    message: z.string().min(1).max(4000),
    windowDays: z.number().int().min(1).max(365).optional(),
    history: z.array(HistorySchema).max(20).optional(),
  })
  .strip()

function streamOf(input: {
  system: string
  messages: Array<{ role: "user" | "assistant"; content: string }>
  signal: AbortSignal
  onEmpty: () => Promise<void>
  onText: () => void
}): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder()
  let received = false

  return new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        const result = streamText({
          model: openRouterChatModel(ANALYTICS_CHAT_MODEL),
          system: input.system,
          messages: input.messages,
          abortSignal: input.signal,
          temperature: 0.3,
        })
        for await (const chunk of result.textStream) {
          if (!chunk) continue
          if (!received) {
            received = true
            input.onText()
          }
          controller.enqueue(encoder.encode(chunk))
        }
      } catch (e) {
        logger.warn("analytics.team", "stream failed", {
          message: e instanceof Error ? e.message : String(e),
        })
      } finally {
        controller.close()
        if (!received) await input.onEmpty()
      }
    },
  })
}

export const POST = withAiProtection("chat", post)

async function post(req: NextRequest, context: { params: Promise<{ businessId: string }> }) {
  try {
    const user = await requireUser()
    await requireWorkspace(user.id, "write")
    await checkRateLimit({
      action: "analytics_team_message",
      identifier: user.id,
      limit: 20,
      windowMs: 10 * 60 * 1000,
    })

    const { businessId } = await context.params
    const parsed = BodySchema.safeParse(await req.json().catch(() => ({})))
    if (!parsed.success) return fail("VALIDATION", "That message didn't look right.", 422)

    const actor = actorOf(user)
    const [{ project }, business] = await Promise.all([
      resolveBusinessAnchorProject({ businessId, actor, permission: "growth.read" }),
      getBusiness({ businessId, actor }),
    ])

    const windowDays = parsed.data.windowDays ?? 30
    const summary = await getProductAnalytics(project.id, windowDays, Date.now(), {})
    const hostname =
      (await verifiedHostnameForBusiness(businessId)) ||
      project.intake?.website?.url ||
      project.sourceUrl ||
      null
    const grounding = buildAnalyticsTeamGrounding({
      businessName: business.name,
      hostname,
      windowDays,
      summary,
    })

    const charge = await chargeAnalyticsTeamMessage({
      userId: user.id,
      businessId,
      messageId: parsed.data.messageId,
    })
    if (!charge.ok || !charge.key) {
      return failInsufficientCredits({
        required: ANALYTICS_CHAT_CREDITS,
        available: charge.available,
        message: `The Analytics Team costs ${ANALYTICS_CHAT_CREDITS} credits per message. Top up to keep asking.`,
        meta: { step: "analytics_team", perMessage: ANALYTICS_CHAT_CREDITS },
      })
    }

    const chargeKey = charge.key
    const history = (parsed.data.history ?? []).map((item) => ({ role: item.role, content: item.content }))
    const messages = [...history, { role: "user" as const, content: parsed.data.message }]

    const stream = streamOf({
      system: grounding.system,
      messages,
      signal: req.signal,
      onEmpty: () => refundAnalyticsTeamMessage({ userId: user.id, businessId, chargeKey }),
      onText: () => undefined,
    })

    return new Response(stream, {
      headers: {
        "content-type": "text/plain; charset=utf-8",
        "cache-control": "no-store, no-transform",
        "x-accel-buffering": "no",
      },
    })
  } catch (e) {
    if (e instanceof Error && /NOT_FOUND|BUSINESS_NOT_FOUND/.test(e.message)) {
      return fail("NOT_FOUND", "We couldn't find this business.", 404)
    }
    return handleRouteError("api.businesses.analytics.chat", e)
  }
}
