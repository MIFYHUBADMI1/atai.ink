import "server-only"

import { ObjectId } from "mongodb"

import {
  CONVERSATION_TITLE_MAX,
  DEFAULT_CONVERSATION_TITLE,
  conversationPreviewFrom,
  conversationTitleFrom,
} from "@/lib/conversations/summary"
import { assistantConversationsCol } from "@/lib/db/collections"
import { cryptoId } from "@/lib/store/id"
import type {
  AssistantConversationDoc,
  AssistantConversationKind,
  AssistantConversationMessage,
  AssistantConversationMongoDoc,
  AssistantConversationSummary,
} from "@/lib/types/assistant-conversation"

/**
 * Saved transcripts for the in-page assistants.
 *
 * The chat routes are stateless — the browser used to own the whole transcript,
 * so a reload erased it. A conversation is now a business-addressed row owned
 * by the account that asked: `userId` scopes every read and write, and
 * `businessId` + `kind` keep the SEO Specialist and the Analytics Team apart.
 *
 * Bounds: the messages array is capped so a long-running chat cannot grow the
 * document without limit. Older turns stay in the transcript the founder sees,
 * but only the cap is persisted — the prompt layer already compacts history.
 */

const MAX_MESSAGES = 200
const MAX_TITLE = CONVERSATION_TITLE_MAX
const DEFAULT_TITLE = DEFAULT_CONVERSATION_TITLE

export {
  conversationPreviewFrom as previewFromMessages,
  conversationTitleFrom as titleFromMessage,
} from "@/lib/conversations/summary"

/**
 * The one rule for growing a transcript: ids already saved are skipped (a
 * retried request reuses its message id), and the cap is never exceeded.
 */
export function mergeAssistantMessages(
  existing: AssistantConversationMessage[],
  additions: AssistantConversationMessage[],
  limit = MAX_MESSAGES,
): AssistantConversationMessage[] {
  const known = new Set(existing.map((message) => message.id))
  const room = Math.max(0, limit - existing.length)
  return [...existing, ...additions.filter((message) => !known.has(message.id)).slice(0, room)]
}

/** A chat keeps the name the founder gave it; the first question names it once. */
export function nextConversationTitle(
  currentTitle: string,
  messages: AssistantConversationMessage[],
): string {
  if (currentTitle && currentTitle !== DEFAULT_TITLE) return currentTitle
  const firstQuestion = messages.find((message) => message.role === "user")
  return firstQuestion ? conversationTitleFrom(firstQuestion.content) : currentTitle
}

function toDoc(row: AssistantConversationMongoDoc): AssistantConversationDoc {
  return {
    id: row.id,
    userId: row.userId,
    businessId: row.businessId,
    kind: row.kind,
    title: row.title,
    messages: row.messages ?? [],
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }
}

function toSummary(row: AssistantConversationMongoDoc): AssistantConversationSummary {
  // The list projects a single message, so the stored fields are the truth;
  // the message is the fallback for a row written before they existed.
  const messages = row.messages ?? []
  return {
    id: row.id,
    title: row.title?.trim() || conversationTitleFrom(messages.find((message) => message.role === "user")?.content ?? ""),
    kind: row.kind,
    messageCount: row.messageCount ?? messages.length,
    preview: row.preview ?? conversationPreviewFrom(messages),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }
}

export async function listAssistantConversations(input: {
  userId: string
  businessId: string
  kind: AssistantConversationKind
  limit?: number
}): Promise<AssistantConversationSummary[]> {
  const col = await assistantConversationsCol()
  const rows = await col
    // A chat is only real once a turn landed in it: the route creates the row
    // before the model answers so it can return the id, and a failed attempt
    // must not appear in history as an empty "New chat".
    .find(
      { userId: input.userId, businessId: input.businessId, kind: input.kind, "messages.0": { $exists: true } },
      // One message, not two hundred: the row only needs a fallback preview.
      { projection: { messages: { $slice: -1 } } },
    )
    .sort({ updatedAt: -1 })
    .limit(Math.min(Math.max(input.limit ?? 40, 1), 100))
    .toArray()
  return rows.map(toSummary)
}

export async function getAssistantConversation(input: {
  id: string
  userId: string
  businessId: string
  kind: AssistantConversationKind
}): Promise<AssistantConversationDoc | null> {
  const col = await assistantConversationsCol()
  const row = await col.findOne({
    id: input.id,
    userId: input.userId,
    businessId: input.businessId,
    kind: input.kind,
  })
  return row ? toDoc(row) : null
}

export async function createAssistantConversation(input: {
  userId: string
  businessId: string
  kind: AssistantConversationKind
  title?: string
}): Promise<AssistantConversationDoc> {
  const now = Date.now()
  const doc: AssistantConversationDoc = {
    id: `ac_${cryptoId()}`,
    userId: input.userId,
    businessId: input.businessId,
    kind: input.kind,
    title: input.title?.trim().slice(0, MAX_TITLE) || DEFAULT_TITLE,
    messages: [],
    createdAt: now,
    updatedAt: now,
  }
  const col = await assistantConversationsCol()
  // Abandoned empty rows (a chat opened, the model never answered) would
  // otherwise accumulate invisibly.
  await col.deleteMany({ userId: input.userId, businessId: input.businessId, kind: input.kind, "messages.0": { $exists: false } })
  await col.insertOne({ ...doc, _id: new ObjectId() })
  return doc
}

/**
 * Append the turn that was just answered. Ids already in the document are
 * skipped, so a retried request that reuses its message id cannot duplicate
 * the question, and a stop that persists a partial reply is still one row.
 */
export async function appendAssistantMessages(input: {
  id: string
  userId: string
  businessId: string
  kind: AssistantConversationKind
  messages: AssistantConversationMessage[]
}): Promise<AssistantConversationDoc | null> {
  const col = await assistantConversationsCol()
  const row = await col.findOne({
    id: input.id,
    userId: input.userId,
    businessId: input.businessId,
    kind: input.kind,
  })
  if (!row) return null

  const existing = row.messages ?? []
  const merged = mergeAssistantMessages(existing, input.messages)
  const title = nextConversationTitle(row.title, merged)

  const updatedAt = Date.now()
  const preview = conversationPreviewFrom(merged)
  await col.updateOne(
    { id: input.id, userId: input.userId, businessId: input.businessId, kind: input.kind },
    {
      $set: { updatedAt, title, preview, messageCount: merged.length },
      ...(merged.length > existing.length
        ? { $push: { messages: { $each: merged.slice(existing.length), $slice: -MAX_MESSAGES } } }
        : {}),
    },
  )
  return toDoc({ ...row, messages: merged, title, preview, messageCount: merged.length, updatedAt })
}

export async function renameAssistantConversation(input: {
  id: string
  userId: string
  businessId: string
  title: string
}): Promise<boolean> {
  const title = input.title.replace(/\s+/g, " ").trim().slice(0, MAX_TITLE)
  if (!title) return false
  const col = await assistantConversationsCol()
  const result = await col.updateOne(
    { id: input.id, userId: input.userId, businessId: input.businessId },
    { $set: { title } },
  )
  return result.matchedCount > 0
}

export async function deleteAssistantConversation(input: {
  id: string
  userId: string
  businessId: string
}): Promise<boolean> {
  const col = await assistantConversationsCol()
  const result = await col.deleteOne({ id: input.id, userId: input.userId, businessId: input.businessId })
  return result.deletedCount > 0
}
