import "server-only"

import { z } from "zod"

import { fail, ok } from "@/lib/api/respond"
import { checkRateLimit } from "@/lib/auth/rate-limit"
import { capabilityAvailability } from "@/lib/runtime/router/adapters/availability"
import {
  MARKET_CHANNELS,
  MARKET_ASPECT_RATIOS,
  MARKET_IMAGE_QUALITIES,
  MARKET_LANGUAGES,
  MARKET_LENGTHS,
  MARKET_TONES,
  MARKET_VIDEO_DURATIONS,
  MARKET_VOICE_STYLES,
  MARKET_KIND_META,
  isMarketContentKind,
} from "@/lib/marketing/studio/market-content"
import {
  deleteMarketContent,
  generateMarketContent,
  getMarketContent,
  getMarketStudioState,
  listMarketContent,
  pollMarketVideo,
  suggestMarketContent,
} from "@/lib/marketing/studio/market-service"
import { isMarketStudioEnabled } from "@/lib/marketing/feature-flags"
import { marketingStudioDenial } from "@/lib/marketing/studio/access"
import {
  MARKET_SUGGESTION_MAX_ASK,
  MARKET_SUGGESTION_MAX_INSTRUCTIONS,
} from "@/lib/marketing/studio/market-suggestion"

/**
 * Shared Studio request handlers.
 *
 * The project route authorises project ownership; the business route
 * authorises business membership and resolves the anchor project first. Both
 * then run the same read/generate/delete logic, so a connected business can
 * never drift into a second Studio implementation.
 */

const KIND_ENUM = z.enum([
  "copy",
  "email",
  "social",
  "timeline",
  "blog",
  "brief",
  "image",
  "voice",
  "video",
])

const BaseGenerateSchema = z
  .object({
    kind: KIND_ENUM,
    brief: z.string().max(2000).default(""),
    title: z.string().max(200).optional(),
    tone: z.enum(MARKET_TONES).optional(),
    language: z.enum(MARKET_LANGUAGES).optional(),
    channel: z.enum(MARKET_CHANNELS).optional(),
    channels: z.array(z.enum(MARKET_CHANNELS)).max(6).optional(),
    audience: z.string().max(400).optional(),
    length: z.enum(MARKET_LENGTHS).optional(),
    aspectRatio: z.enum(MARKET_ASPECT_RATIOS).optional(),
    quality: z.enum(MARKET_IMAGE_QUALITIES).optional(),
    voiceStyle: z.enum(MARKET_VOICE_STYLES).optional(),
    durationSeconds: z.union([z.literal(4), z.literal(6), z.literal(8)]).optional(),
    script: z.string().max(4000).optional(),
    instructions: z.string().max(MARKET_SUGGESTION_MAX_INSTRUCTIONS).optional(),
  })
  .strict()

const SuggestSchema = z
  .object({
    action: z.literal("suggest"),
    kind: KIND_ENUM,
    ask: z.string().max(MARKET_SUGGESTION_MAX_ASK).optional(),
    instructions: z.string().max(MARKET_SUGGESTION_MAX_INSTRUCTIONS).optional(),
  })
  .strict()

const PostSchema = z.discriminatedUnion("action", [
  BaseGenerateSchema.extend({ action: z.literal("generate") }).strict(),
  SuggestSchema,
  z.object({ action: z.literal("pollVideo"), contentId: z.string().min(1).max(80) }).strict(),
])

function capabilityReady(capability: string): { ready: boolean; missing: string[] } {
  const entry = capabilityAvailability()[capability]
  return {
    ready: Boolean(entry?.configured && entry.provider),
    missing: entry?.missingEnvVars ?? [],
  }
}

function requiredCapabilities(kind: string): string[] {
  if (!isMarketContentKind(kind)) return []
  const primary = MARKET_KIND_META[kind].capability
  return kind === "voice" ? ["ai.text", primary] : [primary]
}

export async function getMarketStudioResponse(input: {
  userId: string
  projectId: string
  request: Request
}): Promise<Response> {
  if (!isMarketStudioEnabled()) {
    return ok({ enabled: false, capabilities: [], items: [], creditsAvailable: null })
  }

  const contentId = new URL(input.request.url).searchParams.get("contentId")
  if (contentId) {
    const item = await getMarketContent(input.projectId, contentId)
    if (!item) return fail("NOT_FOUND", "We couldn't find this asset.", 404)
    return ok(item)
  }

  const state = await getMarketStudioState(input.userId, input.projectId)
  const items = await listMarketContent(input.projectId)
  return ok({ enabled: true, ...state, items })
}

export async function postMarketStudioResponse(input: {
  userId: string
  projectId: string
  planOwnerId: string
  request: Request
}): Promise<Response> {
  if (!isMarketStudioEnabled()) {
    return fail("FEATURE_DISABLED", "The AI content studio isn't available right now.", 403)
  }
  const planDenial = await marketingStudioDenial(input.planOwnerId)
  if (planDenial) return fail("PLAN_LIMIT", planDenial.message, 402)

  const parsed = PostSchema.safeParse(await input.request.json().catch(() => ({})))
  if (!parsed.success) {
    return fail("VALIDATION", "Please check the brief and try again.", 422)
  }

  await checkRateLimit({
    action: parsed.data.action === "suggest" ? "market_studio_suggest" : "market_studio_generate",
    identifier: input.userId,
    limit: parsed.data.action === "suggest" ? 60 : 30,
    windowMs: 60 * 60 * 1000,
  })

  if (parsed.data.action === "pollVideo") {
    const item = await pollMarketVideo({
      userId: input.userId,
      projectId: input.projectId,
      contentId: parsed.data.contentId,
    })
    return ok(item)
  }

  if (parsed.data.action === "suggest") {
    const readiness = capabilityReady("ai.text")
    if (!readiness.ready) {
      return fail(
        "AI_UNAVAILABLE",
        readiness.missing.length > 0
          ? `This capability isn't configured on this deployment (missing ${readiness.missing.join(", ")}).`
          : "This AI capability isn't wired on this deployment yet.",
        503,
      )
    }
    const result = await suggestMarketContent({
      userId: input.userId,
      projectId: input.projectId,
      kind: parsed.data.kind,
      ...(parsed.data.ask ? { ask: parsed.data.ask } : {}),
      ...(parsed.data.instructions ? { instructions: parsed.data.instructions } : {}),
    })
    return ok(result)
  }

  const capabilities = requiredCapabilities(parsed.data.kind)
  for (const capability of capabilities) {
    const readiness = capabilityReady(capability)
    if (!readiness.ready) {
      return fail(
        "AI_UNAVAILABLE",
        readiness.missing.length > 0
          ? `This capability isn't configured on this deployment (missing ${readiness.missing.join(", ")}).`
          : "This AI capability isn't wired on this deployment yet.",
        503,
      )
    }
  }

  const item = await generateMarketContent({
    userId: input.userId,
    projectId: input.projectId,
    kind: parsed.data.kind,
    brief: parsed.data.brief,
    ...(parsed.data.title ? { title: parsed.data.title } : {}),
    ...(parsed.data.tone ? { tone: parsed.data.tone } : {}),
    ...(parsed.data.language ? { language: parsed.data.language } : {}),
    ...(parsed.data.channel ? { channel: parsed.data.channel } : {}),
    ...(parsed.data.channels ? { channels: parsed.data.channels } : {}),
    ...(parsed.data.audience ? { audience: parsed.data.audience } : {}),
    ...(parsed.data.length ? { length: parsed.data.length } : {}),
    ...(parsed.data.aspectRatio ? { aspectRatio: parsed.data.aspectRatio } : {}),
    ...(parsed.data.quality ? { quality: parsed.data.quality } : {}),
    ...(parsed.data.voiceStyle ? { voiceStyle: parsed.data.voiceStyle } : {}),
    ...(parsed.data.durationSeconds ? { durationSeconds: parsed.data.durationSeconds } : {}),
    ...(parsed.data.script ? { script: parsed.data.script } : {}),
    ...(parsed.data.instructions ? { instructions: parsed.data.instructions } : {}),
  })

  return ok(item)
}

export async function deleteMarketStudioResponse(input: {
  userId: string
  projectId: string
  request: Request
}): Promise<Response> {
  const contentId = new URL(input.request.url).searchParams.get("contentId")
  if (!contentId) return fail("VALIDATION", "Missing asset id.", 422)

  const deleted = await deleteMarketContent({
    userId: input.userId,
    projectId: input.projectId,
    contentId,
  })
  if (!deleted) return fail("NOT_FOUND", "We couldn't find this asset.", 404)
  return ok({ deleted: true })
}
