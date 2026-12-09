import "server-only"

import { z } from "zod"

import { readJsonBody } from "@/lib/api/request-body"
import { fail, handleRouteError, ok } from "@/lib/api/respond"
import { requireUser } from "@/lib/auth/session"
import { checkRateLimit } from "@/lib/auth/rate-limit"
import { actorOf, requireWorkspace } from "@/lib/business/http"
import { addKnowledgeDocument } from "@/lib/connected-business/knowledge/service"

const BodySchema = z
  .object({
    title: z.string().max(180).optional(),
    fileName: z.string().max(200).optional(),
    mimeType: z.string().max(120).optional(),
    sizeBytes: z.number().int().min(0).max(1_000_000).optional(),
    text: z.string().min(20).max(200_000),
  })
  .strip()

export const maxDuration = 300

export async function POST(request: Request, { params }: { params: Promise<{ businessId: string }> }) {
  try {
    const user = await requireUser()
    await requireWorkspace(user.id, "write")
    const { businessId } = await params
    await checkRateLimit({ action: "knowledge_upload", identifier: user.id, limit: 30, windowMs: 60 * 60 * 1000 })
    const parsed = BodySchema.safeParse(await readJsonBody(request, 512 * 1024))
    if (!parsed.success) {
      return fail("VALIDATION", "Choose a text file or write at least a sentence.", 422)
    }
    return ok(
      await addKnowledgeDocument({
        businessId,
        actor: actorOf(user),
        userId: user.id,
        ...(parsed.data.title ? { title: parsed.data.title } : {}),
        ...(parsed.data.fileName ? { fileName: parsed.data.fileName } : {}),
        ...(parsed.data.mimeType ? { mimeType: parsed.data.mimeType } : {}),
        ...(parsed.data.sizeBytes ? { sizeBytes: parsed.data.sizeBytes } : {}),
        text: parsed.data.text,
      }),
    )
  } catch (error) {
    return handleRouteError("api.businesses.knowledge.documents.post", error)
  }
}
