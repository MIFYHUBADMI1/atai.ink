import type { BusinessKnowledgeChunkDoc } from "@/lib/types/business-knowledge"
import { cosineSimilarity, tokenizeKnowledgeText } from "./text"

/**
 * Pure retrieval scoring. Vector similarity finds paraphrases; lexical overlap
 * keeps exact business names, product names and numbers findable. The two are
 * combined and the best chunk per document survives, so one long document
 * cannot crowd every other source out of the result list.
 *
 * @module lib/connected-business/knowledge/rank
 */

export type RankableKnowledgeChunk = Pick<
  BusinessKnowledgeChunkDoc,
  "id" | "documentId" | "title" | "source" | "url" | "text" | "tokens" | "embedding" | "embeddingDimensions" | "visibility" | "ownerUserId" | "chunkIndex" | "updatedAt"
>

export interface RankedKnowledgeChunk {
  chunk: RankableKnowledgeChunk
  score: number
  vectorScore: number
  lexicalScore: number
}

export function scoreKnowledgeChunk(input: {
  queryTokens: readonly string[]
  queryEmbedding: readonly number[]
  chunk: RankableKnowledgeChunk
}): RankedKnowledgeChunk {
  const { queryTokens, queryEmbedding, chunk } = input
  const vectorScore =
    queryEmbedding.length > 0 && queryEmbedding.length === chunk.embeddingDimensions
      ? cosineSimilarity(queryEmbedding, chunk.embedding)
      : 0

  const chunkTokens = new Set(chunk.tokens.length ? chunk.tokens : tokenizeKnowledgeText(chunk.text))
  const titleTokens = new Set(tokenizeKnowledgeText(chunk.title))
  let hits = 0
  let titleHits = 0
  for (const token of queryTokens) {
    if (chunkTokens.has(token)) hits += 1
    if (titleTokens.has(token)) titleHits += 1
  }
  const coverage = queryTokens.length ? hits / queryTokens.length : 0
  const titleBoost = queryTokens.length ? (titleHits / queryTokens.length) * 0.12 : 0
  const lexicalScore = coverage + titleBoost
  const score = vectorScore * 0.65 + lexicalScore * 0.35

  return { chunk, score, vectorScore, lexicalScore }
}

export function rankKnowledgeChunks(input: {
  query: string
  queryEmbedding: readonly number[]
  chunks: readonly RankableKnowledgeChunk[]
  limit?: number
}): RankedKnowledgeChunk[] {
  const queryTokens = tokenizeKnowledgeText(input.query)
  const limit = Math.max(1, Math.min(input.limit ?? 8, 20))
  const scored = input.chunks
    .map((chunk) => scoreKnowledgeChunk({ queryTokens, queryEmbedding: input.queryEmbedding, chunk }))
    .filter((hit) => hit.score > 0.02)
    .sort((a, b) => b.score - a.score)

  const seen = new Set<string>()
  const results: RankedKnowledgeChunk[] = []
  for (const hit of scored) {
    if (seen.has(hit.chunk.documentId)) continue
    seen.add(hit.chunk.documentId)
    results.push(hit)
    if (results.length >= limit) break
  }
  return results
}
