import "server-only"

import { z } from "zod"

import { readJsonBody } from "@/lib/api/request-body"
import { fail, handleRouteError, ok } from "@/lib/api/respond"
import { requireUser } from "@/lib/auth/session"
import { checkRateLimit } from "@/lib/auth/rate-limit"
import { actorOf, requireWorkspace } from "@/lib/business/http"
import { syncBusinessKnowledge } from "@/lib/connected-business/knowledge/service"
import { SYNCABLE_KNOWLEDGE_SOURCES } from "@/lib/types/business-knowledge"

const BodySchema = z
  .object({
    sources: z.array(z.enum(SYNCABLE_KNOWLEDGE_SOURCES)).min(1).max(5).optional(),
  })
  .strip()

export const maxDuration = 300

export async function POST(request: Request, { params }: { params: Promise<{ businessId: string }> }) {
  try {
    const user = await requireUser()
    await requireWorkspace(user.id, "write")
    const { businessId } = await params
    await checkRateLimit({ action: "knowledge_sync", identifier: user.id, limit: 6, windowMs: 60 * 60 * 1000 })
    const parsed = BodySchema.safeParse(await readJsonBody(request, 8_192))
    if (!parsed.success) return fail("VALIDATION", "Choose a source to sync.", 422)
    return ok(
      await syncBusinessKnowledge({
        businessId,
        actor: actorOf(user),
        userId: user.id,
        ...(parsed.data.sources ? { sources: parsed.data.sources } : {}),
      }),
    )
  } catch (error) {
    return handleRouteError("api.businesses.knowledge.sync", error)
  }
}
