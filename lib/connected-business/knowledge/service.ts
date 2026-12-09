import "server-only"

import { randomUUID } from "node:crypto"

import { requireBusinessAccess } from "@/lib/business/access"
import type { Actor } from "@/lib/business/permissions"
import {
  businessKnowledgeChunksCol,
  businessKnowledgeDocumentsCol,
} from "@/lib/db/collections"
import { AppError } from "@/lib/errors"
import { logger } from "@/lib/logging/logger"
import {
  KNOWLEDGE_SEARCH_NOTE,
  KNOWLEDGE_SOURCE_META,
  KNOWLEDGE_SOURCES,
  SYNCABLE_KNOWLEDGE_SOURCES,
  isSyncableKnowledgeSource,
  knowledgeSourceLabel,
  type BusinessKnowledgeDocumentDoc,
  type KnowledgeDocumentView,
  type KnowledgeOverviewView,
  type KnowledgeSearchResponse,
  type KnowledgeSource,
  type KnowledgeSourceStatus,
  type KnowledgeSyncResponse,
  type KnowledgeSyncSourceResult,
  type KnowledgeUploadResponse,
  type SyncableKnowledgeSource,
} from "@/lib/types/business-knowledge"
import { requireKnowledgeAccess, type KnowledgeAccess } from "./access"
import { MAX_KNOWLEDGE_DOCUMENT_CHARS, chunkKnowledgeText } from "./chunk"
import {
  LOCAL_EMBEDDING_MODEL,
  embedKnowledgeTexts,
  isKnowledgeEmbeddingConfigured,
} from "./embed"
import { rankKnowledgeChunks } from "./rank"
import { knowledgeScopeFilter } from "./scope"
import {
  collectKnowledgeSourceDrafts,
  knowledgeSourceAvailability,
  pruneSourceDocuments,
  type KnowledgeDraft,
} from "./sources"
import { cleanKnowledgeText, snippetFor, tokenizeKnowledgeText } from "./text"

/**
 * Business knowledge base service.
 *
 * Search is business-scoped. A shared document is visible to every member; a
 * private conversation is visible only to the member who synced it. The filter
 * is applied to documents, chunks and the count, so a search cannot return a
 * passage the caller is not allowed to read.
 *
 * @module lib/connected-business/knowledge/service
 */

export const MAX_SEARCH_CHUNKS = 2_500
const MAX_DOCUMENT_TITLE = 180
const MAX_UPLOAD_CHARS = MAX_KNOWLEDGE_DOCUMENT_CHARS

function safeMessage(error: unknown): string {
  if (error instanceof AppError) return error.message
  return "This source could not be indexed. Please try again."
}

function toDocumentView(doc: BusinessKnowledgeDocumentDoc): KnowledgeDocumentView {
  return {
    id: doc.id,
    source: doc.source,
    title: doc.title,
    ...(doc.description ? { description: doc.description } : {}),
    ...(doc.url ? { url: doc.url } : {}),
    ...(doc.fileName ? { fileName: doc.fileName } : {}),
    ...(doc.mimeType ? { mimeType: doc.mimeType } : {}),
    ...(doc.sizeBytes ? { sizeBytes: doc.sizeBytes } : {}),
    textChars: doc.textChars,
    chunkCount: doc.chunkCount,
    status: doc.status,
    ...(doc.error ? { error: doc.error } : {}),
    visibility: doc.visibility,
    ...(doc.ownerUserId ? { ownerUserId: doc.ownerUserId } : {}),
    ...(doc.embeddingModel ? { embeddingModel: doc.embeddingModel } : {}),
    updatedAt: doc.updatedAt,
    ...(doc.indexedAt ? { indexedAt: doc.indexedAt } : {}),
  }
}

async function buildOverview(input: { access: KnowledgeAccess; userId: string }): Promise<KnowledgeOverviewView> {
  const { access, userId } = input
  const scope = knowledgeScopeFilter(access.business.id, userId)
  const documentsCol = await businessKnowledgeDocumentsCol()
  const chunksCol = await businessKnowledgeChunksCol()
  const [documents, allDocuments, totalDocuments, totalChunks, availability] = await Promise.all([
    documentsCol.find(scope).sort({ updatedAt: -1 }).limit(200).toArray(),
    documentsCol
      .find(scope, { projection: { source: 1, chunkCount: 1, indexedAt: 1, embeddingModel: 1, embeddingDimensions: 1 } })
      .toArray(),
    documentsCol.countDocuments(scope),
    chunksCol.countDocuments(scope),
    knowledgeSourceAvailability({
      businessId: access.business.id,
      project: access.project,
      userId,
    }),
  ])

  const views = documents.map(toDocumentView)
  const sources: KnowledgeSourceStatus[] = KNOWLEDGE_SOURCES.map((source) => {
    const meta = KNOWLEDGE_SOURCE_META[source]
    const own = allDocuments.filter((doc) => doc.source === source)
    const lastIndexedAt = own.reduce<number | undefined>(
      (latest, doc) => (doc.indexedAt && (!latest || doc.indexedAt > latest) ? doc.indexedAt : latest),
      undefined,
    )
    return {
      source,
      label: meta.label,
      description: meta.description,
      private: meta.private,
      syncable: meta.syncable,
      available: meta.syncable ? (availability[source as SyncableKnowledgeSource] ?? 0) > 0 : true,
      documentCount: own.length,
      chunkCount: own.reduce((sum, doc) => sum + (doc.chunkCount ?? 0), 0),
      ...(lastIndexedAt ? { lastIndexedAt } : {}),
    }
  })

  const embeddingDoc = allDocuments.find((doc) => doc.embeddingModel)
  const lastIndexedAt = allDocuments.reduce<number | undefined>(
    (latest, doc) => (doc.indexedAt && (!latest || doc.indexedAt > latest) ? doc.indexedAt : latest),
    undefined,
  )
  return {
    businessId: access.business.id,
    businessName: access.business.name,
    documents: views,
    sources,
    stats: {
      documents: totalDocuments,
      chunks: totalChunks,
      sources: sources.filter((source) => source.documentCount > 0).length,
      ...(lastIndexedAt ? { lastIndexedAt } : {}),
    },
    embedding: {
      ...(embeddingDoc?.embeddingModel ? { model: embeddingDoc.embeddingModel } : {}),
      ...(embeddingDoc?.embeddingDimensions ? { dimensions: embeddingDoc.embeddingDimensions } : {}),
      provider:
        embeddingDoc?.embeddingModel && embeddingDoc.embeddingModel !== LOCAL_EMBEDDING_MODEL
          ? "cloudflare"
          : isKnowledgeEmbeddingConfigured()
            ? "cloudflare"
            : "local",
    },
  }
}

async function markDraftFailed(input: {
  businessId: string
  draft: KnowledgeDraft
  createdBy: string
  error: unknown
}): Promise<void> {
  const { businessId, draft, createdBy, error } = input
  const docsCol = await businessKnowledgeDocumentsCol()
  const existing = await docsCol.findOne({ businessId, sourceKey: draft.sourceKey }, { projection: { id: 1 } })
  const now = Date.now()
  await docsCol.updateOne(
    { businessId, sourceKey: draft.sourceKey },
    {
      $set: {
        id: existing?.id ?? randomUUID(),
        businessId,
        source: draft.source,
        sourceKey: draft.sourceKey,
        title: draft.title.slice(0, MAX_DOCUMENT_TITLE),
        ...(draft.description ? { description: draft.description } : {}),
        ...(draft.url ? { url: draft.url } : {}),
        status: "failed",
        error: safeMessage(error),
        visibility: draft.visibility,
        ...(draft.ownerUserId ? { ownerUserId: draft.ownerUserId } : {}),
        updatedAt: now,
      },
      $setOnInsert: { createdAt: now, createdBy, text: "", textChars: 0, chunkCount: 0 },
    },
    { upsert: true },
  )
}

async function indexDraft(input: {
  access: KnowledgeAccess
  draft: KnowledgeDraft
  userId: string
}): Promise<{ documentId: string; chunks: number }> {
  const { access, draft, userId } = input
  const clean = cleanKnowledgeText(draft.text)
  if (clean.length < 20) {
    throw new AppError("VALIDATION", "That source has too little readable text to index.")
  }
  if (clean.length > MAX_UPLOAD_CHARS) {
    throw new AppError("KNOWLEDGE_DOCUMENT_TOO_LARGE")
  }
  const chunks = chunkKnowledgeText(clean)
  if (chunks.length === 0) {
    throw new AppError("VALIDATION", "That source has too little readable text to index.")
  }
  const embedded = await embedKnowledgeTexts(chunks)
  if (embedded.vectors.length !== chunks.length) {
    throw new AppError("KNOWLEDGE_EMBEDDING_FAILED", "The knowledge index returned an incomplete batch. Please try again.", 503)
  }

  const docsCol = await businessKnowledgeDocumentsCol()
  const chunksCol = await businessKnowledgeChunksCol()
  const existing = await docsCol.findOne(
    { businessId: access.business.id, sourceKey: draft.sourceKey },
    { projection: { id: 1 } },
  )
  const documentId = existing?.id ?? randomUUID()
  const now = Date.now()
  const chunkDocs = chunks.map((text, index) => ({
    id: randomUUID(),
    businessId: access.business.id,
    documentId,
    source: draft.source,
    title: draft.title.slice(0, MAX_DOCUMENT_TITLE),
    ...(draft.url ? { url: draft.url } : {}),
    visibility: draft.visibility,
    ...(draft.ownerUserId ? { ownerUserId: draft.ownerUserId } : {}),
    chunkIndex: index,
    text,
    tokens: tokenizeKnowledgeText(text),
    embedding: embedded.vectors[index] ?? [],
    embeddingModel: embedded.model,
    embeddingDimensions: embedded.dimensions,
    createdAt: now,
    updatedAt: now,
  }))

  await chunksCol.insertMany(chunkDocs)
  try {
    await chunksCol.deleteMany({
      businessId: access.business.id,
      documentId,
      id: { $nin: chunkDocs.map((chunk) => chunk.id) },
    })
    await docsCol.updateOne(
      { businessId: access.business.id, sourceKey: draft.sourceKey },
      {
        $set: {
          id: documentId,
          businessId: access.business.id,
          source: draft.source,
          sourceKey: draft.sourceKey,
          title: draft.title.slice(0, MAX_DOCUMENT_TITLE),
          ...(draft.description ? { description: draft.description } : {}),
          ...(draft.url ? { url: draft.url } : {}),
          ...(draft.fileName ? { fileName: draft.fileName.slice(0, 200) } : {}),
          ...(draft.mimeType ? { mimeType: draft.mimeType.slice(0, 120) } : {}),
          ...(draft.sizeBytes ? { sizeBytes: draft.sizeBytes } : {}),
          text: clean,
          textChars: clean.length,
          chunkCount: chunks.length,
          status: "ready",
          visibility: draft.visibility,
          ...(draft.ownerUserId ? { ownerUserId: draft.ownerUserId } : {}),
          embeddingModel: embedded.model,
          embeddingDimensions: embedded.dimensions,
          updatedAt: now,
          indexedAt: now,
        },
        $setOnInsert: { createdAt: now, createdBy: userId },
      },
      { upsert: true },
    )
  } catch (error) {
    await chunksCol.deleteMany({ businessId: access.business.id, documentId, id: { $in: chunkDocs.map((chunk) => chunk.id) } }).catch(() => {})
    throw error
  }
  return { documentId, chunks: chunks.length }
}

export async function getKnowledgeOverview(input: {
  businessId: string
  actor: Actor
  userId: string
}): Promise<KnowledgeOverviewView> {
  const access = await requireKnowledgeAccess({
    businessId: input.businessId,
    actor: input.actor,
    permission: "business.read",
  })
  return buildOverview({ access, userId: input.userId })
}

export async function searchBusinessKnowledge(input: {
  businessId: string
  actor: Actor
  userId: string
  query: string
  limit?: number
}): Promise<KnowledgeSearchResponse> {
  const access = await requireKnowledgeAccess({
    businessId: input.businessId,
    actor: input.actor,
    permission: "business.read",
  })
  const query = input.query.trim().slice(0, 500)
  if (query.length < 2) throw new AppError("VALIDATION", "Ask a question with at least two characters.")
  const startedAt = Date.now()
  const embedded = await embedKnowledgeTexts([query])
  const scope = knowledgeScopeFilter(access.business.id, input.userId)
  const chunksCol = await businessKnowledgeChunksCol()
  const totalChunks = await chunksCol.countDocuments(scope)
  const chunks = await chunksCol.find(scope).sort({ updatedAt: -1 }).limit(MAX_SEARCH_CHUNKS).toArray()
  const ranked = rankKnowledgeChunks({
    query,
    queryEmbedding: embedded.vectors[0] ?? [],
    chunks,
    limit: input.limit ?? 8,
  })
  const results = ranked.map((hit) => ({
    chunkId: hit.chunk.id,
    documentId: hit.chunk.documentId,
    title: hit.chunk.title,
    source: hit.chunk.source,
    sourceLabel: knowledgeSourceLabel(hit.chunk.source),
    ...(hit.chunk.url ? { url: hit.chunk.url } : {}),
    snippet: snippetFor(hit.chunk.text, query),
    score: Number(hit.score.toFixed(4)),
    citation: {
      documentId: hit.chunk.documentId,
      title: hit.chunk.title,
      source: hit.chunk.source,
      sourceLabel: knowledgeSourceLabel(hit.chunk.source),
      ...(hit.chunk.url ? { url: hit.chunk.url } : {}),
    },
    visibility: hit.chunk.visibility,
    updatedAt: hit.chunk.updatedAt,
  }))
  return {
    query,
    results,
    indexedChunks: totalChunks,
    sampled: totalChunks > chunks.length,
    tookMs: Date.now() - startedAt,
    embedding: {
      model: embedded.model,
      dimensions: embedded.dimensions,
      provider: embedded.provider,
    },
    note: KNOWLEDGE_SEARCH_NOTE,
  }
}

export async function syncBusinessKnowledge(input: {
  businessId: string
  actor: Actor
  userId: string
  sources?: readonly string[]
}): Promise<KnowledgeSyncResponse> {
  const access = await requireKnowledgeAccess({
    businessId: input.businessId,
    actor: input.actor,
    permission: "business.manage",
  })
  const requested = input.sources?.length
    ? input.sources.filter(isSyncableKnowledgeSource)
    : [...SYNCABLE_KNOWLEDGE_SOURCES]
  const unique = [...new Set(requested)]
  const results: KnowledgeSyncSourceResult[] = []

  for (const source of unique) {
    const meta = KNOWLEDGE_SOURCE_META[source]
    try {
      const drafts = await collectKnowledgeSourceDrafts({
        source,
        businessId: access.business.id,
        project: access.project,
        userId: input.userId,
      })
      let documents = 0
      let chunks = 0
      let failures = 0
      for (const draft of drafts) {
        try {
          const indexed = await indexDraft({ access, draft, userId: input.userId })
          documents += 1
          chunks += indexed.chunks
        } catch (error) {
          failures += 1
          await markDraftFailed({
            businessId: access.business.id,
            draft,
            createdBy: input.userId,
            error,
          }).catch(() => {})
          logger.warn("knowledge.sync", "source document failed", {
            businessId: access.business.id,
            source,
            sourceKey: draft.sourceKey,
            message: safeMessage(error),
          })
        }
      }
      await pruneSourceDocuments({
        businessId: access.business.id,
        source,
        keepSourceKeys: new Set(drafts.map((draft) => draft.sourceKey)),
        userId: input.userId,
        privateSource: meta.private,
      })
      results.push({
        source,
        status: failures > 0 ? "failed" : drafts.length > 0 ? "ok" : "skipped",
        documents,
        chunks,
        ...(failures > 0
          ? { message: `${failures} document${failures === 1 ? "" : "s"} could not be indexed.` }
          : drafts.length === 0
            ? { message: "Nothing to index yet." }
            : {}),
      })
    } catch (error) {
      logger.error("knowledge.sync", "source sync failed", {
        businessId: access.business.id,
        source,
        message: safeMessage(error),
      })
      results.push({ source, status: "failed", documents: 0, chunks: 0, message: safeMessage(error) })
    }
  }

  return { results, overview: await buildOverview({ access, userId: input.userId }) }
}

export async function addKnowledgeDocument(input: {
  businessId: string
  actor: Actor
  userId: string
  title?: string
  fileName?: string
  mimeType?: string
  sizeBytes?: number
  text: string
}): Promise<KnowledgeUploadResponse> {
  const access = await requireKnowledgeAccess({
    businessId: input.businessId,
    actor: input.actor,
    permission: "business.manage",
  })
  const clean = cleanKnowledgeText(input.text)
  if (clean.length < 20) throw new AppError("VALIDATION", "Add at least a sentence of readable text.")
  if (clean.length > MAX_UPLOAD_CHARS) throw new AppError("KNOWLEDGE_DOCUMENT_TOO_LARGE")
  const source: KnowledgeSource = input.fileName ? "upload" : "note"
  const title = (input.title?.trim() || input.fileName?.trim() || "Untitled note").slice(0, MAX_DOCUMENT_TITLE)
  const draft: KnowledgeDraft = {
    source,
    sourceKey: `${source}:${randomUUID()}`,
    title,
    ...(input.fileName ? { fileName: input.fileName } : {}),
    ...(input.mimeType ? { mimeType: input.mimeType } : {}),
    ...(input.sizeBytes ? { sizeBytes: input.sizeBytes } : {}),
    text: clean,
    visibility: "business",
  }
  let indexed: { documentId: string; chunks: number }
  try {
    indexed = await indexDraft({ access, draft, userId: input.userId })
  } catch (error) {
    await markDraftFailed({ businessId: access.business.id, draft, createdBy: input.userId, error }).catch(() => {})
    throw error
  }
  const doc = await (await businessKnowledgeDocumentsCol()).findOne({
    businessId: access.business.id,
    id: indexed.documentId,
  })
  if (!doc) throw new AppError("KNOWLEDGE_DOCUMENT_NOT_FOUND")
  return { document: toDocumentView(doc), overview: await buildOverview({ access, userId: input.userId }) }
}

export async function deleteKnowledgeDocument(input: {
  businessId: string
  actor: Actor
  userId: string
  documentId: string
}): Promise<KnowledgeOverviewView> {
  const access = await requireKnowledgeAccess({
    businessId: input.businessId,
    actor: input.actor,
    permission: "business.read",
  })
  const docsCol = await businessKnowledgeDocumentsCol()
  const doc = await docsCol.findOne({ businessId: access.business.id, id: input.documentId })
  if (!doc) throw new AppError("KNOWLEDGE_DOCUMENT_NOT_FOUND")
  const privateOwner = doc.visibility === "private" && doc.ownerUserId === input.userId
  if (!privateOwner) {
    await requireBusinessAccess({
      businessId: access.business.id,
      actor: input.actor,
      permission: "business.manage",
    })
  }
  await Promise.all([
    docsCol.deleteOne({ businessId: access.business.id, id: input.documentId }),
    (await businessKnowledgeChunksCol()).deleteMany({
      businessId: access.business.id,
      documentId: input.documentId,
    }),
  ])
  return buildOverview({ access, userId: input.userId })
}
