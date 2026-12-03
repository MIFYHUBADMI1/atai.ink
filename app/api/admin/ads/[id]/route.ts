import { z } from "zod"
import { requireAdmin } from "@/lib/auth/session"
import { ok, fail, handleRouteError } from "@/lib/api/respond"
import {
  AD_REQUEST_PRIORITIES,
  isAdRequestStatus,
} from "@/lib/types/ads"
import { getAdRequestById } from "@/lib/marketing/ads/requests"
import {
  assignAdRequest,
  setAdRequestPriority,
  transitionAdRequest,
} from "@/lib/marketing/ads/lifecycle"
import { refundAdRequest } from "@/lib/marketing/ads/billing"
import { buildCampaignDossier, buildFallbackDossier } from "@/lib/marketing/ads/dossier"
import { logger } from "@/lib/logging/logger"

const PatchSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("status"), status: z.string(), detail: z.string().max(2000).optional() }).strict(),
  z.object({ action: z.literal("assign") }).strict(),
  z.object({ action: z.literal("priority"), priority: z.enum(AD_REQUEST_PRIORITIES) }).strict(),
  z.object({ action: z.literal("refund"), reason: z.string().max(1000).optional() }).strict(),
])

async function payload(requestId: string) {
  const request = await getAdRequestById(requestId)
  if (!request) return null
  let dossierError: string | null = null
  const dossier = await buildCampaignDossier(request).catch((error) => {
    dossierError = errorDetail(error)
    logger.error("api.admin.ads.get", "dossier failed", { requestId, message: dossierError })
    return buildFallbackDossier(request)
  })
  return { request, dossier, dossierError }
}

function errorDetail(error: unknown): string {
  const message = error instanceof Error ? `${error.name}: ${error.message}` : String(error)
  return message
    .replace(/(mongodb(?:\+srv)?:\/\/\S+|atai_(?:development|production)_\S+|Bearer\s+\S+)/gi, "[redacted]")
    .slice(0, 300)
}

export const maxDuration = 60

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  let id = ""
  try {
    await requireAdmin()
    id = (await params).id
    const data = await payload(id)
    if (!data) return fail("VALIDATION", "We couldn't find that campaign request.", 404)
    return ok(data)
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    logger.error("api.admin.ads.get", "campaign detail failed", { requestId: id, message })
    return fail("UNKNOWN", "Could not load this campaign.", 500, undefined, { detail: message })
  }
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const admin = await requireAdmin()
    const { id } = await params
    const existing = await getAdRequestById(id)
    if (!existing) return fail("VALIDATION", "We couldn't find that campaign request.", 404)

    const parsed = PatchSchema.safeParse(await req.json().catch(() => ({})))
    if (!parsed.success) return fail("VALIDATION", "Check the request and try again.", 422)
    const body = parsed.data

    if (body.action === "status") {
      if (!isAdRequestStatus(body.status)) return fail("VALIDATION")
      await transitionAdRequest({
        requestId: id,
        to: body.status,
        actor: "admin",
        actorUserId: admin.id,
        detail: body.detail,
      })
    } else if (body.action === "assign") {
      await assignAdRequest({ requestId: id, adminId: admin.id, adminEmail: admin.email })
    } else if (body.action === "priority") {
      await setAdRequestPriority({ requestId: id, adminId: admin.id, priority: body.priority })
    } else if (body.action === "refund") {
      await refundAdRequest({ requestId: id, adminId: admin.id, reason: body.reason })
    }

    const data = await payload(id)
    if (!data) return fail("VALIDATION", "We couldn't find that campaign request.", 404)
    return ok(data)
  } catch (e) {
    return handleRouteError("api.admin.ads.patch", e)
  }
}
