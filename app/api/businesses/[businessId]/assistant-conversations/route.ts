import "server-only"

import { z } from "zod"

import { fail, handleRouteError, ok } from "@/lib/api/respond"
import { requireUser } from "@/lib/auth/session"
import { actorOf, requireWorkspace } from "@/lib/business/http"
import { resolveBusinessAnchorProject } from "@/lib/connected-business/anchor"
import {
  createAssistantConversation,
  listAssistantConversations,
} from "@/lib/connected-business/assistant-conversations"

export const runtime = "nodejs"

const KindSchema = z.enum(["seo_specialist", "analytics_team"])

const CreateSchema = z
  .object({
    kind: KindSchema,
    title: z.string().min(1).max(80).optional(),
  })
  .strip()

/**
 * GET /api/businesses/[businessId]/assistant-conversations?kind=…
 * The history list for one assistant. Summaries only — a transcript is read
 * from the per-conversation route so the drawer stays cheap.
 */
export async function GET(req: Request, { params }: { params: Promise<{ businessId: string }> }) {
  try {
    const user = await requireUser()
    await requireWorkspace(user.id, "read")
    const { businessId } = await params

    const kind = KindSchema.safeParse(new URL(req.url).searchParams.get("kind"))
    if (!kind.success) return fail("VALIDATION", "Choose which assistant's history to list.", 422)

    await resolveBusinessAnchorProject({ businessId, actor: actorOf(user), permission: "growth.read" })

    const conversations = await listAssistantConversations({
      userId: user.id,
      businessId,
      kind: kind.data,
    })
    return ok({ conversations })
  } catch (error) {
    return handleRouteError("api.businesses.assistantConversations.get", error)
  }
}

/** POST — start an empty chat so the next question has somewhere to land. */
export async function POST(req: Request, { params }: { params: Promise<{ businessId: string }> }) {
  try {
    const user = await requireUser()
    await requireWorkspace(user.id, "write")
    const { businessId } = await params

    const parsed = CreateSchema.safeParse(await req.json().catch(() => ({})))
    if (!parsed.success) return fail("VALIDATION", "Check the chat request and try again.", 422)

    await resolveBusinessAnchorProject({ businessId, actor: actorOf(user), permission: "growth.read" })

    const conversation = await createAssistantConversation({
      userId: user.id,
      businessId,
      kind: parsed.data.kind,
    })
    return ok({ conversation })
  } catch (error) {
    return handleRouteError("api.businesses.assistantConversations.post", error)
  }
}
