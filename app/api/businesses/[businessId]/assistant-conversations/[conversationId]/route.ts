import "server-only"

import { z } from "zod"

import { fail, handleRouteError, ok } from "@/lib/api/respond"
import { requireUser } from "@/lib/auth/session"
import { actorOf, requireWorkspace } from "@/lib/business/http"
import { resolveBusinessAnchorProject } from "@/lib/connected-business/anchor"
import {
  deleteAssistantConversation,
  getAssistantConversation,
  renameAssistantConversation,
} from "@/lib/connected-business/assistant-conversations"

export const runtime = "nodejs"

const KindSchema = z.enum(["seo_specialist", "analytics_team"])

const RenameSchema = z
  .object({
    title: z.string().trim().min(1).max(80),
  })
  .strip()

/**
 * GET /api/businesses/[businessId]/assistant-conversations/[conversationId]?kind=…
 * One transcript, owner-scoped. A row that belongs to another account or
 * another assistant answers 404, exactly like a missing one.
 */
export async function GET(req: Request, { params }: { params: Promise<{ businessId: string; conversationId: string }> }) {
  try {
    const user = await requireUser()
    await requireWorkspace(user.id, "read")
    const { businessId, conversationId } = await params

    const kind = KindSchema.safeParse(new URL(req.url).searchParams.get("kind"))
    if (!kind.success) return fail("VALIDATION", "Choose which assistant's history to open.", 422)

    await resolveBusinessAnchorProject({ businessId, actor: actorOf(user), permission: "growth.read" })

    const conversation = await getAssistantConversation({
      id: conversationId,
      userId: user.id,
      businessId,
      kind: kind.data,
    })
    if (!conversation) return fail("NOT_FOUND", "That chat was not found.", 404)
    return ok({ conversation })
  } catch (error) {
    return handleRouteError("api.businesses.assistantConversations.conversation.get", error)
  }
}

/** PATCH — rename one saved chat. */
export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ businessId: string; conversationId: string }> },
) {
  try {
    const user = await requireUser()
    await requireWorkspace(user.id, "write")
    const { businessId, conversationId } = await params

    const parsed = RenameSchema.safeParse(await req.json().catch(() => ({})))
    if (!parsed.success) return fail("VALIDATION", "Give the chat a name under 80 characters.", 422)

    await resolveBusinessAnchorProject({ businessId, actor: actorOf(user), permission: "growth.read" })

    const renamed = await renameAssistantConversation({
      id: conversationId,
      userId: user.id,
      businessId,
      title: parsed.data.title,
    })
    if (!renamed) return fail("NOT_FOUND", "That chat was not found.", 404)
    return ok({ renamed: true })
  } catch (error) {
    return handleRouteError("api.businesses.assistantConversations.conversation.patch", error)
  }
}

/** DELETE — remove one saved chat and its transcript. */
export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ businessId: string; conversationId: string }> },
) {
  try {
    const user = await requireUser()
    await requireWorkspace(user.id, "write")
    const { businessId, conversationId } = await params

    await resolveBusinessAnchorProject({ businessId, actor: actorOf(user), permission: "growth.read" })

    const deleted = await deleteAssistantConversation({
      id: conversationId,
      userId: user.id,
      businessId,
    })
    if (!deleted) return fail("NOT_FOUND", "That chat was not found.", 404)
    return ok({ deleted: true })
  } catch (error) {
    return handleRouteError("api.businesses.assistantConversations.conversation.delete", error)
  }
}
