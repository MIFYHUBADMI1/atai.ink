import "server-only"

import { AppError } from "@/lib/errors"
import { logger } from "@/lib/logging/logger"
import { getCloudflareEmbeddingModel } from "@/lib/runtime/router/adapters/cloudflare/config"
import { executeRunEmbedding } from "@/lib/runtime/router/adapters/cloudflare/client"
import { toEmbedResult } from "@/lib/runtime/router/adapters/cloudflare/mapper"
import { tokenizeKnowledgeText } from "./text"

/**
 * The knowledge base uses the same Workers AI embedding adapter as the runtime
 * `ai.embed` capability. When the deployment has no embedding provider, a
 * deterministic local hash embedding keeps the base searchable in development
 * and tests; production is expected to configure Cloudflare.
 *
 * @module lib/connected-business/knowledge/embed
 */

export const LOCAL_EMBEDDING_MODEL = "local-hash-v1"
export const LOCAL_EMBEDDING_DIMENSIONS = 256
const PROVIDER_BATCH = 32

export interface KnowledgeEmbeddingResult {
  vectors: number[][]
  model: string
  dimensions: number
  provider: "cloudflare" | "local"
}

export function isKnowledgeEmbeddingConfigured(): boolean {
  return Boolean(process.env.CLOUDFLARE_ACCOUNT_ID && process.env.CLOUDFLARE_API_TOKEN)
}

function hashToken(token: string): number {
  let hash = 0x811c9dc5
  for (let i = 0; i < token.length; i += 1) {
    hash ^= token.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return hash >>> 0
}

function localEmbedding(text: string): number[] {
  const vector = new Array<number>(LOCAL_EMBEDDING_DIMENSIONS).fill(0)
  const tokens = tokenizeKnowledgeText(text)
  for (const token of tokens) {
    const hash = hashToken(token)
    const index = hash % LOCAL_EMBEDDING_DIMENSIONS
    const sign = (hash & 0x100) === 0 ? 1 : -1
    vector[index] += sign
  }
  let norm = 0
  for (const value of vector) norm += value * value
  if (norm > 0) {
    const divisor = Math.sqrt(norm)
    for (let i = 0; i < vector.length; i += 1) vector[i] = (vector[i] ?? 0) / divisor
  }
  return vector
}

async function cloudflareEmbeddings(texts: string[]): Promise<KnowledgeEmbeddingResult> {
  const model = getCloudflareEmbeddingModel()
  const vectors: number[][] = []
  for (let start = 0; start < texts.length; start += PROVIDER_BATCH) {
    const batch = texts.slice(start, start + PROVIDER_BATCH)
    const totalChars = batch.reduce((sum, text) => sum + text.length, 0)
    const response = await executeRunEmbedding({ model, body: { text: batch } })
    const result = toEmbedResult(response, model, totalChars)
    if (result.data.embeddings.length !== batch.length) {
      throw new AppError(
        "KNOWLEDGE_EMBEDDING_FAILED",
        "The knowledge index returned an incomplete embedding batch. Please try again.",
        503,
      )
    }
    vectors.push(...result.data.embeddings)
  }
  return {
    vectors,
    model,
    dimensions: vectors[0]?.length ?? 0,
    provider: "cloudflare",
  }
}

/**
 * Embed a batch of texts. Provider failures are reported, not silently
 * downgraded: a half-indexed base that later answers from a different vector
 * space is worse than a clear retry.
 */
export async function embedKnowledgeTexts(texts: string[]): Promise<KnowledgeEmbeddingResult> {
  if (texts.length === 0) {
    return { vectors: [], model: LOCAL_EMBEDDING_MODEL, dimensions: LOCAL_EMBEDDING_DIMENSIONS, provider: "local" }
  }
  if (!isKnowledgeEmbeddingConfigured()) {
    return {
      vectors: texts.map(localEmbedding),
      model: LOCAL_EMBEDDING_MODEL,
      dimensions: LOCAL_EMBEDDING_DIMENSIONS,
      provider: "local",
    }
  }
  try {
    return await cloudflareEmbeddings(texts)
  } catch (error) {
    logger.error("knowledge.embed", "embedding provider failed", {
      message: error instanceof Error ? error.message : String(error),
      texts: texts.length,
    })
    if (error instanceof AppError) throw error
    throw new AppError(
      "KNOWLEDGE_EMBEDDING_FAILED",
      "The knowledge index could not be updated right now. Please try again.",
      503,
    )
  }
}
