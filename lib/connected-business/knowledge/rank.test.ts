import { describe, expect, it } from "vitest"

import type { RankableKnowledgeChunk } from "./rank"
import { rankKnowledgeChunks, scoreKnowledgeChunk } from "./rank"

function chunk(input: Partial<RankableKnowledgeChunk> & Pick<RankableKnowledgeChunk, "id" | "documentId" | "title" | "text">): RankableKnowledgeChunk {
  return {
    source: "note",
    tokens: [],
    embedding: [],
    embeddingDimensions: 0,
    visibility: "business",
    chunkIndex: 0,
    updatedAt: 1,
    ...input,
  }
}

describe("knowledge ranking", () => {
  it("ranks an exact lexical match above an unrelated passage", () => {
    const chunks = [
      chunk({
        id: "a",
        documentId: "doc-seo",
        title: "SEO audit",
        text: "The title tag is missing on the pricing page.",
        tokens: ["title", "tag", "missing", "pricing", "page"],
      }),
      chunk({
        id: "b",
        documentId: "doc-billing",
        title: "Billing",
        text: "Invoices are sent on the first day of the month.",
        tokens: ["invoices", "sent", "first", "day", "month"],
      }),
    ]
    const ranked = rankKnowledgeChunks({ query: "missing title tag", queryEmbedding: [], chunks })
    expect(ranked[0]?.chunk.documentId).toBe("doc-seo")
    expect(ranked.map((hit) => hit.chunk.documentId)).not.toContain("doc-billing")
  })

  it("keeps the best passage per document", () => {
    const chunks = [
      chunk({
        id: "a1",
        documentId: "doc-1",
        title: "Refund policy",
        text: "Refunds are available for thirty days.",
        tokens: ["refunds", "available", "thirty", "days"],
      }),
      chunk({
        id: "a2",
        documentId: "doc-1",
        title: "Refund policy",
        text: "The refund policy covers annual plans too.",
        tokens: ["refund", "policy", "covers", "annual", "plans"],
      }),
    ]
    const ranked = rankKnowledgeChunks({ query: "refund policy annual", queryEmbedding: [], chunks })
    expect(ranked).toHaveLength(1)
    expect(ranked[0]?.chunk.id).toBe("a2")
  })

  it("uses vector similarity when lexical overlap is absent", () => {
    const hit = scoreKnowledgeChunk({
      queryTokens: ["retention"],
      queryEmbedding: [1, 0],
      chunk: chunk({
        id: "a",
        documentId: "doc-1",
        title: "Cohorts",
        text: "Weekly cohorts show returning customers.",
        tokens: ["weekly", "cohorts", "returning", "customers"],
        embedding: [1, 0],
        embeddingDimensions: 2,
      }),
    })
    expect(hit.vectorScore).toBeCloseTo(1)
    expect(hit.score).toBeGreaterThan(0.5)
  })

  it("does not compare vectors from a different embedding space", () => {
    const hit = scoreKnowledgeChunk({
      queryTokens: ["pricing"],
      queryEmbedding: [1, 0],
      chunk: chunk({
        id: "a",
        documentId: "doc-1",
        title: "Pricing",
        text: "Pricing starts at twenty credits.",
        tokens: ["pricing", "starts", "twenty", "credits"],
        embedding: [1, 0, 0],
        embeddingDimensions: 3,
      }),
    })
    expect(hit.vectorScore).toBe(0)
    expect(hit.lexicalScore).toBeGreaterThan(0)
  })
})
