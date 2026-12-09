import "server-only"

import { streamText } from "ai"
import type { NextRequest } from "next/server"
import { z } from "zod"

import { withAiProtection } from "@/lib/api/ai-protection"
import { fail, failInsufficientCredits, handleRouteError } from "@/lib/api/respond"
import {
  ANALYTICS_CHAT_CREDITS,
  analyticsBriefUrl,
  parseAnalyticsTeamActions,
} from "@/lib/analytics/product/team-chat"
import { getProductAnalytics } from "@/lib/analytics/product/service"
import { requireUser } from "@/lib/auth/session"
import { checkRateLimit } from "@/lib/auth/rate-limit"
import { authorizeBI, entitlementDenial } from "@/lib/billing/entitlements/require"
import { getAvailableCredits } from "@/lib/billing/credit-service"
import { actorOf, requireWorkspace } from "@/lib/business/http"
import { getBusiness } from "@/lib/business/service"
import { resolveBusinessTeamSettings } from "@/lib/business/team-settings"
import { openRouterChatModel } from "@/lib/analysis/model"
import {
  analyticsChatFallbackModelId,
  analyticsChatModelId,
  buildAnalyticsTeamGrounding,
  chargeAnalyticsTeamMessage,
  refundAnalyticsTeamMessage,
} from "@/lib/connected-business/analytics-team"
import { resolveBusinessAnchorProject, verifiedHostnameForBusiness } from "@/lib/connected-business/anchor"
import {
  appendAssistantMessages,
  createAssistantConversation,
  getAssistantConversation,
} from "@/lib/connected-business/assistant-conversations"
import { keepAlive } from "@/lib/server/keep-alive"
import { logger } from "@/lib/logging/logger"

/**
 * POST /api/businesses/[businessId]/analytics/chat — one Analytics Team reply.
 *
 * The model is a free-tier OpenRouter model chosen server-side (see
 * `analyticsChatModelId`); a client-supplied model is ignored (the body schema
 * strips unknown keys and never reads one). Each
 * message costs a flat 20 credits, charged before the stream starts so an
 * insufficient balance is a real 402. Nothing is charged when no text arrives.
 *
 * The system prompt carries only the PII-free brief and confidence read for
 * the requested window — no events and no identifiers reach the model.
 */

/** How long the first token may take before the attempt is abandoned. */
const FIRST_TOKEN_TIMEOUT_MS = 25_000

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
    conversationId: z.string().min(4).max(80).optional(),
  })
  .strip()

interface ReplyStream {
  body: ReadableStream<Uint8Array>
  modelId: string
}

/** Pump the provider iterator into the response, starting with the token that
 * already arrived (the caller awaited it so a failed call can be a real 502). */
function streamFrom(
  iterator: AsyncIterator<string>,
  first: string,
  controller: AbortController,
  onEnd: (text: string) => void,
): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder()
  // Done, provider error and a founder pressing Stop all hand the text that
  // reached the browser to `onEnd`, so the saved chat is what was read.
  let text = first
  let ended = false
  const finish = () => {
    if (ended) return
    ended = true
    onEnd(text)
  }
  return new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(encoder.encode(first))
    },
    async pull(controller) {
      try {
        const next = await iterator.next()
        if (next.done) {
          finish()
          controller.close()
          return
        }
        if (next.value) {
          text += next.value
          controller.enqueue(encoder.encode(next.value))
        }
      } catch (e) {
        logger.warn("analytics.team", "stream ended early", {
          message: e instanceof Error ? e.message : String(e),
        })
        finish()
        controller.close()
      }
    },
    cancel() {
      finish()
      controller.abort()
      void iterator.return?.(undefined)
    },
  })
}

/**
 * Open a reply. The first token is awaited *before* the response is built, so
 * a provider or model failure is a JSON error the founder can retry rather
 * than a 200 that streams nothing. One retry runs on the free fallback model
 * when the primary fails before its first token.
 */
async function openReply(input: {
  system: string
  messages: Array<{ role: "user" | "assistant"; content: string }>
  signal: AbortSignal
  onEnd: (text: string) => void
}): Promise<ReplyStream | null> {
  const primary = analyticsChatModelId()
  const fallback = analyticsChatFallbackModelId()
  const attempts = primary === fallback ? [primary] : [primary, fallback]

  for (const modelId of attempts) {
    // The signal covers the whole generation so a founder who closes the
    // drawer stops paying for tokens, but the timer guards only the wait for
    // the first token — a slow reply is not a failed one.
    const controller = new AbortController()
    const onClientAbort = () => controller.abort()
    input.signal.addEventListener("abort", onClientAbort, { once: true })
    const firstTokenTimer = setTimeout(() => controller.abort(), FIRST_TOKEN_TIMEOUT_MS)

    try {
      const result = streamText({
        model: openRouterChatModel(modelId),
        system: input.system,
        messages: input.messages,
        abortSignal: controller.signal,
        temperature: 0.3,
      })
      const iterator = result.textStream[Symbol.asyncIterator]()
      const first = await iterator.next()
      clearTimeout(firstTokenTimer)
      if (first.done || !first.value) {
        logger.warn("analytics.team", "empty first token", { model: modelId })
        continue
      }
      return { modelId, body: streamFrom(iterator, first.value, controller, input.onEnd) }
    } catch (e) {
      clearTimeout(firstTokenTimer)
      logger.warn("analytics.team", "model attempt failed", {
        model: modelId,
        message: e instanceof Error ? e.message : String(e),
      })
    }
  }
  return null
}

export const POST = withAiProtection("chat", post)

async function post(req: NextRequest, context: { params: Promise<{ businessId: string }> }) {
  try {
    const user = await requireUser()
    await requireWorkspace(user.id, "write")
    const planDenied = entitlementDenial(await authorizeBI(user.id))
    if (planDenied) return fail("PLAN_LIMIT", planDenied.message, 402)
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

    // Refuse before the expensive read: a founder without 20 credits should
    // not start a 20,000-event scan. The consume below re-checks atomically.
    const available = await getAvailableCredits(user.id)
    if (available < ANALYTICS_CHAT_CREDITS) {
      return failInsufficientCredits({
        required: ANALYTICS_CHAT_CREDITS,
        available,
        message: `The Analytics Team costs ${ANALYTICS_CHAT_CREDITS} credits per message. Top up to keep asking.`,
        meta: { step: "analytics_team", perMessage: ANALYTICS_CHAT_CREDITS },
      })
    }

    const windowDays = parsed.data.windowDays ?? 30
    const [summary, verifiedHost] = await Promise.all([
      getProductAnalytics(project.id, windowDays, Date.now(), {}),
      verifiedHostnameForBusiness(businessId),
    ])
    const hostname = verifiedHost || project.intake?.website?.url || project.sourceUrl || null
    const grounding = buildAnalyticsTeamGrounding({
      businessName: business.name,
      hostname,
      windowDays,
      summary,
      briefUrl: analyticsBriefUrl(businessId, windowDays),
      team: resolveBusinessTeamSettings(business.teamSettings).analyticsTeam,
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

    // Created only after a model answered: a failed attempt must not leave an
    // empty chat behind in the founder's history.
    const conversation = parsed.data.conversationId
      ? (await getAssistantConversation({
          id: parsed.data.conversationId,
          userId: user.id,
          businessId,
          kind: "analytics_team",
        })) ?? (await createAssistantConversation({ userId: user.id, businessId, kind: "analytics_team" }))
      : await createAssistantConversation({ userId: user.id, businessId, kind: "analytics_team" })

    const askedAt = Date.now()
    const reply = await openReply({
      system: grounding.system,
      messages,
      signal: req.signal,
      onEnd: (text) => {
        // Only the prose is history; the action block is a command, not text.
        const answer = parseAnalyticsTeamActions(text).text.trim()
        if (!answer) return
        keepAlive(
          appendAssistantMessages({
            id: conversation.id,
            userId: user.id,
            businessId,
            kind: "analytics_team",
            messages: [
              { id: parsed.data.messageId, role: "user", content: parsed.data.message, at: askedAt },
              { id: `${parsed.data.messageId}_reply`, role: "assistant", content: answer, at: Date.now() },
            ],
          }),
        )
      },
    })
    if (!reply) {
      await refundAnalyticsTeamMessage({ userId: user.id, businessId, chargeKey })
      return fail(
        "UPSTREAM_UNAVAILABLE",
        "The Analytics Team could not reach a model. Try again — this message was not charged.",
        502,
      )
    }

    return new Response(reply.body, {
      headers: {
        "content-type": "text/plain; charset=utf-8",
        "cache-control": "no-store, no-transform",
        "x-accel-buffering": "no",
        "x-analytics-model": reply.modelId,
        "x-assistant-conversation-id": conversation.id,
      },
    })
  } catch (e) {
    if (e instanceof Error && /NOT_FOUND|BUSINESS_NOT_FOUND/.test(e.message)) {
      return fail("NOT_FOUND", "We couldn't find this business.", 404)
    }
    return handleRouteError("api.businesses.analytics.chat", e)
  }
}
