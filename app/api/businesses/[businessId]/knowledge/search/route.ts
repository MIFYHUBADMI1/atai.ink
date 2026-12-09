import "server-only"

import { z } from "zod"

import { readJsonBody } from "@/lib/api/request-body"
import { fail, handleRouteError, ok } from "@/lib/api/respond"
import { requireUser } from "@/lib/auth/session"
import { checkRateLimit } from "@/lib/auth/rate-limit"
import { actorOf, requireWorkspace } from "@/lib/business/http"
import { searchBusinessKnowledge } from "@/lib/connected-business/knowledge/service"

const BodySchema = z
  .object({
    query: z.string().min(2).max(500),
    limit: z.number().int().min(1).max(20).optional(),
  })
  .strip()

export const maxDuration = 60

export async function POST(request: Request, { params }: { params: Promise<{ businessId: string }> }) {
  try {
    const user = await requireUser()
    await requireWorkspace(user.id, "read")
    const { businessId } = await params
    await checkRateLimit({ action: "knowledge_search", identifier: user.id, limit: 120, windowMs: 60_000 })
    const parsed = BodySchema.safeParse(await readJsonBody(request, 8_192))
    if (!parsed.success) return fail("VALIDATION", "Ask a question with at least two characters.", 422)
    return ok(
      await searchBusinessKnowledge({
        businessId,
        actor: actorOf(user),
        userId: user.id,
        query: parsed.data.query,
        ...(parsed.data.limit ? { limit: parsed.data.limit } : {}),
      }),
    )
  } catch (error) {
    return handleRouteError("api.businesses.knowledge.search", error)
  }
}
