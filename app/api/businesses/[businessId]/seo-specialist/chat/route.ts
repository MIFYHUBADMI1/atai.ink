import "server-only"

import { streamText } from "ai"
import type { NextRequest } from "next/server"
import { z } from "zod"

import { openRouterChatModel } from "@/lib/analysis/model"
import { withAiProtection } from "@/lib/api/ai-protection"
import { fail, failInsufficientCredits, handleRouteError } from "@/lib/api/respond"
import { requireUser } from "@/lib/auth/session"
import { checkRateLimit } from "@/lib/auth/rate-limit"
import { authorizeSeo, entitlementDenial } from "@/lib/billing/entitlements/require"
import { getAvailableCredits } from "@/lib/billing/credit-service"
import { actorOf, requireWorkspace } from "@/lib/business/http"
import { getBusiness } from "@/lib/business/service"
import { resolveBusinessTeamSettings } from "@/lib/business/team-settings"
import { resolveBusinessAnchorProject, verifiedHostnameForBusiness } from "@/lib/connected-business/anchor"
import {
  appendAssistantMessages,
  createAssistantConversation,
  getAssistantConversation,
} from "@/lib/connected-business/assistant-conversations"
import { buildSeoJourney } from "@/lib/connected-business/seo-journey"
import { buildSeoOptimizationReport } from "@/lib/connected-business/seo-optimization"
import {
  buildSeoSpecialistGrounding,
  chargeSeoSpecialistMessage,
  refundSeoSpecialistMessage,
  seoSpecialistChatFallbackModelId,
  seoSpecialistChatModelId,
} from "@/lib/connected-business/seo-specialist"
import { parseSpecialistActions } from "@/lib/connected-business/seo-specialist-chat"
import { SEO_SPECIALIST_CHAT_CREDITS } from "@/lib/connected-business/seo-specialist-chat"
import type { SeoBriefAudit } from "@/lib/connected-business/seo-fix-brief"
import { buildIntakeView } from "@/lib/existing-business/view"
import { logger } from "@/lib/logging/logger"
import { getLatestSeoAudit } from "@/lib/marketing/seo/service"
import { emptyProductSummary } from "@/lib/analytics/product/summary"
import { getProductAnalyticsReport } from "@/lib/analytics/product/service"
import { listProjectDomains } from "@/lib/domain/service"
import { keepAlive } from "@/lib/server/keep-alive"

/**
 * POST /api/businesses/[businessId]/seo-specialist/chat — one SEO Specialist
 * reply. Same shape and price as the Analytics Team chat (20 credits, charged
 * before the stream, refunded when no text arrives); the difference is the
 * grounding: the five-stage SEO fix brief plus the clicked item, never events.
 */

const FIRST_TOKEN_TIMEOUT_MS = 25_000

export const runtime = "nodejs"
export const maxDuration = 60

const HistorySchema = z.object({ role: z.enum(["user", "assistant"]), content: z.string().min(1).max(4000) }).strip()

const ContextSchema = z
  .object({
    id: z.string().min(1).max(120),
    kind: z.enum(["finding", "issue", "page", "opportunity", "suggestion", "audit"]),
    title: z.string().min(1).max(240),
    severity: z.enum(["critical", "high", "medium", "low", "info"]).nullish(),
    status: z.string().max(80).nullish(),
    evidence: z.string().max(2000).nullish(),
    action: z.string().max(2000).nullish(),
    path: z.string().max(300).nullish(),
    detail: z.string().max(2000).nullish(),
  })
  .strip()

const BodySchema = z
  .object({
    messageId: z.string().min(8).max(120),
    message: z.string().min(1).max(4000),
    history: z.array(HistorySchema).max(20).optional(),
    context: ContextSchema.nullish(),
    conversationId: z.string().min(4).max(80).optional(),
  })
  .strip()

function hostnameOf(url?: string | null): string | null {
  if (!url) return null
  try {
    return new URL(url).hostname
  } catch {
    return null
  }
}

interface ReplyStream {
  body: ReadableStream<Uint8Array>
  modelId: string
}

function streamFrom(
  iterator: AsyncIterator<string>,
  first: string,
  controller: AbortController,
  onEnd: (text: string) => void,
): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder()
  // Every way the stream can end — done, provider error, founder pressing
  // Stop — hands the text that actually reached the browser to `onEnd`, so the
  // saved transcript matches what was read, not what was hoped for.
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
        logger.warn("seo.specialist", "stream ended early", {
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

async function openReply(input: {
  system: string
  messages: Array<{ role: "user" | "assistant"; content: string }>
  signal: AbortSignal
  onEnd: (text: string) => void
}): Promise<ReplyStream | null> {
  const primary = seoSpecialistChatModelId()
  const fallback = seoSpecialistChatFallbackModelId()
  const attempts = primary === fallback ? [primary] : [primary, fallback]

  for (const modelId of attempts) {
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
        logger.warn("seo.specialist", "empty first token", { model: modelId })
        continue
      }
      return { modelId, body: streamFrom(iterator, first.value, controller, input.onEnd) }
    } catch (e) {
      clearTimeout(firstTokenTimer)
      logger.warn("seo.specialist", "model attempt failed", {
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
    const planDenied = entitlementDenial(await authorizeSeo(user.id))
    if (planDenied) return fail("PLAN_LIMIT", planDenied.message, 402)
    await checkRateLimit({
      action: "seo_specialist_message",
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

    const available = await getAvailableCredits(user.id)
    if (available < SEO_SPECIALIST_CHAT_CREDITS) {
      return failInsufficientCredits({
        required: SEO_SPECIALIST_CHAT_CREDITS,
        available,
        message: `The SEO Specialist costs ${SEO_SPECIALIST_CHAT_CREDITS} credits per message. Top up to keep asking.`,
        meta: { step: "seo_specialist", perMessage: SEO_SPECIALIST_CHAT_CREDITS },
      })
    }

    const windowDays = 30
    const [domains, verifiedHost, analytics, seoLatest] = await Promise.all([
      listProjectDomains(project.id),
      verifiedHostnameForBusiness(businessId),
      getProductAnalyticsReport(project.id, windowDays).catch(() => ({
        summary: emptyProductSummary(windowDays),
        pages: [],
        sampled: false,
        since: Date.now() - windowDays * 24 * 60 * 60 * 1000,
        until: Date.now(),
        windowDays,
      })),
      getLatestSeoAudit(project.id),
    ])

    const view = buildIntakeView(project, domains)
    const reading = project.intake?.website?.reading ?? null
    const assessment = view.assessment.result ?? null
    const hostname = verifiedHost ?? hostnameOf(project.intake?.website?.url ?? project.sourceUrl ?? null)
    const verified = Boolean(verifiedHost)
    const seoReport = buildSeoOptimizationReport({ audit: seoLatest, summary: analytics.summary, pages: analytics.pages })
    const journey = buildSeoJourney({
      businessId,
      hostname,
      verified,
      reading,
      ...(project.intake?.website?.status ? { websiteStageStatus: project.intake.website.status } : {}),
      ...(project.intake?.website?.errorMessage ? { websiteError: project.intake.website.errorMessage } : {}),
      assessment,
      assessmentAttemptedAt: view.assessment.attemptedAt ?? null,
      auditStatus: seoLatest?.status ?? null,
      auditCreatedAt: seoLatest?.createdAt ?? null,
      report: seoReport,
      analysis: seoLatest?.analysis ?? null,
      analysisRaw: seoLatest?.analysisRaw ?? null,
      analysisParseIssue: seoLatest?.analysisParseIssue ?? null,
      analysisModel: seoLatest?.recommendationsMeta?.model ?? null,
      analytics: analytics.summary,
      auditEnabled: true,
      auditReady: Boolean(hostname),
    })

    const score =
      seoLatest?.status === "completed" && seoLatest.auditScore?.value != null ? seoLatest.auditScore.value : null
    const audit: SeoBriefAudit | null = seoLatest
      ? {
          url: seoLatest.url,
          status: seoLatest.status === "failed" ? "failed" : "completed",
          score: {
            pass: seoLatest.score?.pass ?? 0,
            fail: seoLatest.score?.fail ?? 0,
            notObserved: seoLatest.score?.notObserved ?? 0,
          },
          auditScore: seoLatest.auditScore ?? null,
          pagesCrawled: seoLatest.pagesCrawled,
          findings: seoLatest.findings,
          searchVisibility: seoLatest.searchVisibility ?? null,
          analysisRaw: seoLatest.analysisRaw ?? null,
          analysisParseIssue: seoLatest.analysisParseIssue ?? null,
          createdAt: seoLatest.createdAt,
        }
      : null

    const grounding = buildSeoSpecialistGrounding({
      businessName: business.name,
      hostname,
      brief: {
        businessName: business.name,
        siteUrl: seoLatest?.url ?? (hostname ? `https://${hostname}` : ""),
        journey,
        reading,
        assessment,
        audit,
        run: {
          verified,
          pagesRead: reading?.pages.length ?? 0,
          assessmentAt: assessment?.generatedAt ?? null,
          score,
          analyticsSessions: journey.evidence.summary.analyticsSessions,
          windowDays,
        },
      },
      activeContext: parsed.data.context ?? null,
      score,
      team: resolveBusinessTeamSettings(business.teamSettings).seoSpecialist,
      analytics: {
        windowDays,
        sessions: journey.evidence.summary.analyticsSessions,
        visitors: journey.evidence.summary.analyticsVisitors,
        pageViews: journey.evidence.summary.analyticsPageViews,
        exits: journey.evidence.summary.analyticsExits,
        exitRate: journey.evidence.summary.analyticsExitRate,
      },
    })

    const charge = await chargeSeoSpecialistMessage({
      userId: user.id,
      businessId,
      messageId: parsed.data.messageId,
    })
    if (!charge.ok || !charge.key) {
      return failInsufficientCredits({
        required: SEO_SPECIALIST_CHAT_CREDITS,
        available: charge.available,
        message: `The SEO Specialist costs ${SEO_SPECIALIST_CHAT_CREDITS} credits per message. Top up to keep asking.`,
        meta: { step: "seo_specialist", perMessage: SEO_SPECIALIST_CHAT_CREDITS },
      })
    }

    const chargeKey = charge.key
    const history = (parsed.data.history ?? []).map((item) => ({ role: item.role, content: item.content }))
    const messages = [...history, { role: "user" as const, content: parsed.data.message }]

    // The conversation is created only once a model answered, so a failed
    // attempt never leaves an empty chat in the founder's history.
    const conversation = parsed.data.conversationId
      ? (await getAssistantConversation({
          id: parsed.data.conversationId,
          userId: user.id,
          businessId,
          kind: "seo_specialist",
        })) ??
        (await createAssistantConversation({ userId: user.id, businessId, kind: "seo_specialist" }))
      : await createAssistantConversation({ userId: user.id, businessId, kind: "seo_specialist" })

    const askedAt = Date.now()
    const reply = await openReply({
      system: grounding.system,
      messages,
      signal: req.signal,
      onEnd: (text) => {
        // The transcript stores what the founder read: the action block is a
        // command for the page, not something to replay in history.
        const answer = parseSpecialistActions(text).text.trim()
        if (!answer) return
        keepAlive(
          appendAssistantMessages({
            id: conversation.id,
            userId: user.id,
            businessId,
            kind: "seo_specialist",
            messages: [
              { id: parsed.data.messageId, role: "user", content: parsed.data.message, at: askedAt },
              { id: `${parsed.data.messageId}_reply`, role: "assistant", content: answer, at: Date.now() },
            ],
          }),
        )
      },
    })
    if (!reply) {
      await refundSeoSpecialistMessage({ userId: user.id, businessId, chargeKey })
      return fail(
        "UPSTREAM_UNAVAILABLE",
        "The SEO Specialist could not reach a model. Try again — this message was not charged.",
        502,
      )
    }

    return new Response(reply.body, {
      headers: {
        "content-type": "text/plain; charset=utf-8",
        "cache-control": "no-store, no-transform",
        "x-accel-buffering": "no",
        "x-seo-specialist-model": reply.modelId,
        "x-assistant-conversation-id": conversation.id,
      },
    })
  } catch (e) {
    if (e instanceof Error && /NOT_FOUND|BUSINESS_NOT_FOUND/.test(e.message)) {
      return fail("NOT_FOUND", "We couldn't find this business.", 404)
    }
    return handleRouteError("api.businesses.seoSpecialist.chat", e)
  }
}
