import "server-only"

import {
  createCofounderConversation,
  getCofounderConversation,
  getLatestConversationForProject,
  listCofounderConversations,
} from "@/lib/cofounder/conversation"
import type { CofounderConversationDoc } from "@/lib/cofounder/types"
import type { CofounderConversationSummary } from "@/lib/cofounder/workspace-types"

/**
 * A connected business gets its own co-founder conversation.
 *
 * Conversations are user-scoped and reused across navigation, so without this
 * a business plan page would replay the build conversation — the exact leak the
 * two-surface rule exists to prevent. A conversation is "this business's" when
 * its `activeProjectId` is the business's anchor project.
 */
export async function findBusinessConversation(
  userId: string,
  projectId: string,
): Promise<CofounderConversationDoc | null> {
  return getLatestConversationForProject(userId, projectId)
}

/** Every saved planning chat for this business, newest first. */
export async function listBusinessConversations(
  userId: string,
  projectId: string,
): Promise<CofounderConversationSummary[]> {
  return listCofounderConversations(userId, { activeProjectId: projectId })
}

/** One saved chat, but only when it belongs to this business. */
export async function getBusinessConversation(
  userId: string,
  projectId: string,
  conversationId: string,
): Promise<CofounderConversationDoc | null> {
  const found = await getCofounderConversation(conversationId, userId)
  return found && found.activeProjectId === projectId ? found : null
}

/**
 * Start a fresh planning thread without leaving an abandoned empty row behind
 * every time the founder presses "New plan" and changes their mind.
 */
export async function startBusinessConversation(
  userId: string,
  projectId: string,
): Promise<CofounderConversationDoc> {
  const latest = await findBusinessConversation(userId, projectId)
  if (latest && latest.messages.length === 0) return latest
  return createCofounderConversation(userId, projectId)
}

export async function resolveBusinessConversation(
  userId: string,
  projectId: string,
  conversationId?: string,
): Promise<CofounderConversationDoc> {
  if (conversationId) {
    const found = await getBusinessConversation(userId, projectId, conversationId)
    if (found) return found
  }
  return (await findBusinessConversation(userId, projectId)) ?? createCofounderConversation(userId, projectId)
}
