import "server-only"
import { ObjectId, type Filter } from "mongodb"
import { cofounderConversationsCol, cofounderPendingActionsCol } from "@/lib/db/collections"
import { cryptoId } from "@/lib/store/id"
import {
  CONVERSATION_TITLE_MAX,
  DEFAULT_CONVERSATION_TITLE,
  conversationPreviewFrom,
  conversationTitleFrom,
} from "@/lib/conversations/summary"
import type { CofounderConversationDoc, CofounderConversationMessage } from "./types"
import type { CofounderConversationSummary } from "./workspace-types"

/**
 * Workspace-level Co-founder conversation persistence (spec section 27).
 *
 * The conversation belongs to the USER, not to a project — it survives
 * navigation between surfaces. Message shape reuses the existing
 * `ConversationMessage` conventions (id/role/content/at) plus an optional
 * structured action payload for action cards.
 *
 * The messages array is capped to keep documents small (performance, spec
 * section 77); older context is handled by the prompt layer, not by
 * unbounded history.
 */

const MAX_MESSAGES = 200

function toDoc(doc: import("./types").CofounderConversationMongoDoc): CofounderConversationDoc {
  return {
    id: doc.id,
    userId: doc.userId,
    messages: doc.messages ?? [],
    ...(doc.title ? { title: doc.title } : {}),
    activeProjectId: doc.activeProjectId,
    projectContextReferences: doc.projectContextReferences ?? [],
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  }
}

export async function getCofounderConversation(id: string, userId: string): Promise<CofounderConversationDoc | null> {
  const col = await cofounderConversationsCol()
  const doc = await col.findOne({ id, userId })
  if (!doc) return null
  return toDoc(doc)
}

/** Load the user's most recent conversation, or null. */
export async function getLatestCofounderConversation(userId: string): Promise<CofounderConversationDoc | null> {
  const col = await cofounderConversationsCol()
  const doc = await col.find({ userId }).sort({ updatedAt: -1 }).limit(1).next()
  if (!doc) return null
  return toDoc(doc)
}

/**
 * The newest conversation that belongs to one project/business scope.
 *
 * The workspace's global "latest" query is the wrong answer for a surface that
 * owns a scope: a founder who chatted on the build workspace would otherwise
 * open the business plan page and find that transcript replayed there.
 */
export async function getLatestConversationForProject(
  userId: string,
  activeProjectId: string,
): Promise<CofounderConversationDoc | null> {
  const col = await cofounderConversationsCol()
  const doc = await col
    .find({ userId, activeProjectId })
    .sort({ updatedAt: -1 })
    .limit(1)
    .next()
  if (!doc) return null
  return toDoc(doc)
}

/**
 * The chats this founder can reopen for one scope, newest first.
 *
 * A conversation with no turns is not history: the workspace creates a row
 * before a reply exists so it can name the turn, and a failed attempt must
 * not leave an empty "New chat" behind. `includeGlobal` is for the floating
 * panel, whose pool is the workspace-wide thread plus the current project's.
 */
export async function listCofounderConversations(
  userId: string,
  options: { activeProjectId?: string | null; includeGlobal?: boolean; limit?: number } = {},
): Promise<CofounderConversationSummary[]> {
  const col = await cofounderConversationsCol()
  const filter: Filter<import("./types").CofounderConversationMongoDoc> = {
    userId,
    "messages.0": { $exists: true },
  }
  if (options.activeProjectId) {
    filter.activeProjectId = (
      options.includeGlobal ? { $in: [options.activeProjectId, null] } : options.activeProjectId
    ) as never
  } else {
    filter.activeProjectId = { $in: [null] } as never
  }
  const rows = await col
    // One message, not two hundred: the row only needs a fallback preview.
    .find(filter, { projection: { messages: { $slice: -1 } } })
    .sort({ updatedAt: -1 })
    .limit(Math.min(Math.max(options.limit ?? 40, 1), 100))
    .toArray()
  return rows.map(toSummary)
}

function toSummary(row: import("./types").CofounderConversationMongoDoc): CofounderConversationSummary {
  // The list projects a single message, so the stored fields are the truth;
  // the message is the fallback for a row written before they existed.
  const messages = row.messages ?? []
  const firstQuestion = messages.find((message) => message.role === "user")
  return {
    id: row.id,
    title: row.title?.trim() || (firstQuestion ? conversationTitleFrom(firstQuestion.content) : DEFAULT_CONVERSATION_TITLE),
    messageCount: row.messageCount ?? messages.length,
    preview: row.preview ?? conversationPreviewFrom(messages),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }
}

export async function renameCofounderConversation(id: string, userId: string, title: string): Promise<boolean> {
  const clean = title.trim().slice(0, CONVERSATION_TITLE_MAX)
  if (!clean) return false
  const col = await cofounderConversationsCol()
  const result = await col.updateOne({ id, userId }, { $set: { title: clean, updatedAt: Date.now() } })
  return result.matchedCount > 0
}

/** Deleting a transcript also retires the approvals that belong to it. */
export async function deleteCofounderConversation(id: string, userId: string): Promise<boolean> {
  const col = await cofounderConversationsCol()
  const result = await col.deleteOne({ id, userId })
  if (!result.deletedCount) return false
  await (await cofounderPendingActionsCol()).updateMany(
    { conversationId: id, status: { $in: ["pending", "approved"] } },
    { $set: { status: "expired", expiresAt: Date.now() } },
  )
  return true
}

export async function createCofounderConversation(userId: string, activeProjectId?: string): Promise<CofounderConversationDoc> {
  const now = Date.now()
  const doc: CofounderConversationDoc = {
    id: `cc_${cryptoId()}`,
    userId,
    messages: [],
    activeProjectId,
    projectContextReferences: activeProjectId ? [activeProjectId] : [],
    createdAt: now,
    updatedAt: now,
  }
  const col = await cofounderConversationsCol()
  // An abandoned empty row (a chat opened, no turn landed) is not history.
  await col.deleteMany({
    userId,
    ...(activeProjectId ? { activeProjectId } : { activeProjectId: { $in: [null] } }),
    "messages.0": { $exists: false },
  } as Filter<import("./types").CofounderConversationMongoDoc>)
  await col.insertOne({ ...doc, _id: new ObjectId() })
  return doc
}

/**
 * The one conversation for a given scope.
 *
 * `activeProjectId` is normalized to `null` before comparison: a stored global
 * conversation has `activeProjectId: null`, and `undefined === null` is false —
 * without this the global scope would create a fresh conversation every time.
 */
export async function resolveCofounderConversation(
  userId: string,
  options: { conversationId?: string; activeProjectId?: string } = {},
): Promise<CofounderConversationDoc> {
  const target = options.activeProjectId ?? null

  if (options.conversationId) {
    const found = await getCofounderConversation(options.conversationId, userId)
    if (found && (found.activeProjectId ?? null) === target) return found
  }

  const col = await cofounderConversationsCol()
  // `$in: [null]` matches both an explicit null and a missing field, which is
  // what a global conversation looks like after an insert.
  const filter = (
    target ? { userId, activeProjectId: target } : { userId, activeProjectId: { $in: [null] } }
  ) as Filter<import("./types").CofounderConversationMongoDoc>
  const doc = await col.find(filter).sort({ updatedAt: -1 }).limit(1).next()
  if (doc) return toDoc(doc)

  return createCofounderConversation(userId, target ?? undefined)
}

export async function appendCofounderMessages(
  conversationId: string,
  userId: string,
  messages: CofounderConversationMessage[],
  context?: { activeProjectId?: string },
): Promise<void> {
  const col = await cofounderConversationsCol()
  const row = await col.findOne({ id: conversationId, userId })
  if (!row) return

  const existing = row.messages ?? []
  const known = new Set(existing.map((message) => message.id))
  const additions = messages.filter((message) => !known.has(message.id))
  const merged = [...existing, ...additions].slice(-MAX_MESSAGES)

  // One write per turn: the message list and the fields the history row reads
  // land together, so a list never has to load a transcript to describe it.
  const set: Record<string, unknown> = {
    updatedAt: Date.now(),
    messageCount: merged.length,
    preview: conversationPreviewFrom(merged),
  }
  if (!row.title?.trim()) {
    const firstQuestion = merged.find((message) => message.role === "user")
    if (firstQuestion) set.title = conversationTitleFrom(firstQuestion.content)
  }
  if (context?.activeProjectId !== undefined) {
    set.activeProjectId = context.activeProjectId
    if (context.activeProjectId) {
      set.projectContextReferences = [
        ...new Set([...(row.projectContextReferences ?? []), context.activeProjectId]),
      ]
    }
  }
  await col.updateOne(
    { id: conversationId, userId },
    {
      $set: set,
      // The push stays atomic; the derived fields are corrected by the next
      // turn if two writers ever race.
      ...(additions.length
        ? { $push: { messages: { $each: additions, $slice: -MAX_MESSAGES } } }
        : {}),
    },
  )
}

/**
 * Update one stored message in place.
 *
 * `appendCofounderMessages` deliberately skips an id it already holds, so a
 * resolution update pushed through it was silently dropped and a settled card
 * came back as pending on reload. The positional operator keeps this a single
 * atomic write and never grows the transcript.
 */
export async function updateCofounderMessage(
  conversationId: string,
  userId: string,
  message: CofounderConversationMessage,
): Promise<boolean> {
  const col = await cofounderConversationsCol()
  const set: Record<string, unknown> = {
    "messages.$.content": message.content,
    "messages.$.action": message.action ?? null,
    updatedAt: Date.now(),
  }
  const result = await col.updateOne(
    { id: conversationId, userId, "messages.id": message.id },
    { $set: set },
  )
  return result.modifiedCount > 0
}

/** Build a conversation message record with the shared shape. */
export function cofounderMessage(
  role: CofounderConversationMessage["role"],
  content: string,
  action?: CofounderConversationMessage["action"],
): CofounderConversationMessage {
  return { id: cryptoId(), role, content, at: Date.now(), ...(action ? { action } : {}) }
}

/** Bounded multi-turn memory for the workspace agent (Phase 0 W4 / D-02).
 * At most this many recent whole messages are replayed into a turn. */
export const MAX_HISTORY_MESSAGES = 12
/** Soft character ceiling for the replayed transcript. Older whole messages
 * are trimmed to stay under it; the most recent turn always survives. */
export const MAX_HISTORY_CHARS = 12_000

/**
 * Render prior conversation turns into a compact, role-labelled transcript for
 * replay into the agent prompt. The caller passes ONLY earlier turns (the
 * current founder message is persisted after the model call, so it is never in
 * this list) — this helper does not deduplicate the current message.
 *
 * Each message is flattened to a single line so a prior turn cannot pose as a
 * structural prompt delimiter; the prompt layer wraps the result as untrusted
 * content. Bounds trim the OLDEST messages first, keeping recent continuity.
 */
export function buildHistoryBlock(
  messages: CofounderConversationMessage[],
  limit: number = MAX_HISTORY_MESSAGES,
): string {
  if (!messages?.length) return ""
  const recent = limit > 0 ? messages.slice(-limit) : []
  const lines: string[] = []
  let used = 0
  // Walk newest → oldest so the most recent context always survives the bound.
  for (let i = recent.length - 1; i >= 0; i--) {
    const m = recent[i]
    const content = (m.content ?? "").replace(/\s+/g, " ").trim()
    if (!content) continue
    const role = m.role === "user" ? "Founder" : m.role === "assistant" ? "You" : "System"
    const line = `${role}: ${content}`
    if (lines.length && used + line.length > MAX_HISTORY_CHARS) break
    lines.unshift(line)
    used += line.length
  }
  return lines.join("\n")
}
