import "server-only"

import { z } from "zod"

import { fail, handleRouteError, ok } from "@/lib/api/respond"
import { checkRateLimit } from "@/lib/auth/rate-limit"
import { requireUser } from "@/lib/auth/session"
import {
  deleteCofounderConversation,
  getCofounderConversation,
  renameCofounderConversation,
} from "@/lib/cofounder/conversation"

export const runtime = "nodejs"

const RenameSchema = z
  .object({
    title: z.string().trim().min(1).max(80),
  })
  .strip()

/**
 * One saved co-founder chat. Ownership is the only gate: a conversation is the
 * account's, whichever surface created it. A row that belongs to someone else
 * answers 404 exactly like a missing one.
 */

export async function GET(_req: Request, { params }: { params: Promise<{ conversationId: string }> }) {
  try {
    const user = await requireUser()
    const { conversationId } = await params
    const conversation = await getCofounderConversation(conversationId, user.id)
    if (!conversation) return fail("NOT_FOUND", "That chat was not found.", 404)
    return ok({ conversation })
  } catch (error) {
    return handleRouteError("api.cofounder.conversations.conversation.get", error)
  }
}

export async function PATCH(req: Request, { params }: { params: Promise<{ conversationId: string }> }) {
  try {
    const user = await requireUser()
    await checkRateLimit({
      action: "cofounder_conversation_write",
      identifier: user.id,
      limit: 30,
      windowMs: 60 * 1000,
    })
    const { conversationId } = await params

    const parsed = RenameSchema.safeParse(await req.json().catch(() => ({})))
    if (!parsed.success) return fail("VALIDATION", "Give the chat a name under 80 characters.", 422)

    const renamed = await renameCofounderConversation(conversationId, user.id, parsed.data.title)
    if (!renamed) return fail("NOT_FOUND", "That chat was not found.", 404)
    return ok({ renamed: true })
  } catch (error) {
    return handleRouteError("api.cofounder.conversations.conversation.patch", error)
  }
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ conversationId: string }> }) {
  try {
    const user = await requireUser()
    await checkRateLimit({
      action: "cofounder_conversation_write",
      identifier: user.id,
      limit: 30,
      windowMs: 60 * 1000,
    })
    const { conversationId } = await params

    const deleted = await deleteCofounderConversation(conversationId, user.id)
    if (!deleted) return fail("NOT_FOUND", "That chat was not found.", 404)
    return ok({ deleted: true })
  } catch (error) {
    return handleRouteError("api.cofounder.conversations.conversation.delete", error)
  }
}
