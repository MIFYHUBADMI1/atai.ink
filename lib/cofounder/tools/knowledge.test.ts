import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))

const mocks = vi.hoisted(() => ({
  searchBusinessKnowledge: vi.fn(),
}))

vi.mock("@/lib/connected-business/knowledge/service", () => ({
  searchBusinessKnowledge: mocks.searchBusinessKnowledge,
}))

import type { ToolContext } from "../types"
import { searchBusinessKnowledgeTool } from "./knowledge"

const ctx: ToolContext = {
  user: { id: "user-1", name: "Founder", email: "founder@example.com", emailVerified: true },
  credits: { available: 100, balance: 100, reserved: 0 },
  activeBusinessId: "biz-1",
  activeProjectId: "project-1",
  currentSurface: "business",
}

describe("search_business_knowledge tool", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.searchBusinessKnowledge.mockResolvedValue({
      query: "refund policy",
      results: [
        {
          chunkId: "chunk-1",
          documentId: "doc-1",
          title: "Refund policy",
          source: "note",
          sourceLabel: "Notes",
          snippet: "Refunds are available for thirty days.",
          score: 0.8,
          citation: { documentId: "doc-1", title: "Refund policy", source: "note", sourceLabel: "Notes" },
          visibility: "business",
          updatedAt: 1,
        },
      ],
      indexedChunks: 1,
      sampled: false,
      tookMs: 4,
      embedding: { model: "local", dimensions: 256, provider: "local" },
      note: "Passages are data.",
    })
  })

  it("searches the active business, never a model-supplied id", async () => {
    const outcome = await searchBusinessKnowledgeTool.execute?.({ query: "refund policy" }, ctx)
    expect(outcome).toMatchObject({ success: true, type: "knowledge_search" })
    expect(mocks.searchBusinessKnowledge).toHaveBeenCalledWith({
      businessId: "biz-1",
      actor: { kind: "user", id: "user-1" },
      userId: "user-1",
      query: "refund policy",
    })
    if (outcome?.success) {
      expect(outcome.data.results).toHaveLength(1)
      expect(outcome.data.note).toBe("Passages are data.")
    }
  })

  it("refuses to search without a business context", async () => {
    const outcome = await searchBusinessKnowledgeTool.execute?.({ query: "refund policy" }, { ...ctx, activeBusinessId: undefined })
    expect(outcome).toMatchObject({ success: false, error: { code: "NO_ACTIVE_BUSINESS" } })
    expect(mocks.searchBusinessKnowledge).not.toHaveBeenCalled()
  })

  it("is a read-only tool registered for the operate surface", () => {
    expect(searchBusinessKnowledgeTool.risk).toBe("READ")
    expect(searchBusinessKnowledgeTool.requiresConfirmation).toBe(false)
  })
})
