import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))

const mocks = vi.hoisted(() => ({
  requireUser: vi.fn(),
  requireWorkspace: vi.fn(),
  checkRateLimit: vi.fn(),
  getKnowledgeOverview: vi.fn(),
  searchBusinessKnowledge: vi.fn(),
  syncBusinessKnowledge: vi.fn(),
  addKnowledgeDocument: vi.fn(),
  deleteKnowledgeDocument: vi.fn(),
}))

vi.mock("@/lib/auth/session", () => ({ requireUser: mocks.requireUser }))
vi.mock("@/lib/business/http", () => ({
  requireWorkspace: mocks.requireWorkspace,
  actorOf: () => ({ kind: "user", id: "user-1" }),
}))
vi.mock("@/lib/auth/rate-limit", () => ({ checkRateLimit: mocks.checkRateLimit }))
vi.mock("@/lib/connected-business/knowledge/service", () => ({
  getKnowledgeOverview: mocks.getKnowledgeOverview,
  searchBusinessKnowledge: mocks.searchBusinessKnowledge,
  syncBusinessKnowledge: mocks.syncBusinessKnowledge,
  addKnowledgeDocument: mocks.addKnowledgeDocument,
  deleteKnowledgeDocument: mocks.deleteKnowledgeDocument,
}))

import { AppError } from "@/lib/errors"
import { DELETE } from "./documents/[documentId]/route"
import { POST as upload } from "./documents/route"
import { GET } from "./route"
import { POST as search } from "./search/route"
import { POST as sync } from "./sync/route"

const BUSINESS_ID = "biz-1"
const params = { params: Promise.resolve({ businessId: BUSINESS_ID }) }
const documentParams = { params: Promise.resolve({ businessId: BUSINESS_ID, documentId: "doc-1" }) }

function request(body: unknown, url = `https://app.example/api/businesses/${BUSINESS_ID}/knowledge`): Request {
  return new Request(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  })
}

const overview = {
  businessId: BUSINESS_ID,
  businessName: "Shop",
  documents: [],
  sources: [],
  stats: { documents: 0, chunks: 0, sources: 0 },
  embedding: { provider: "local" },
}

describe("business knowledge routes", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.requireUser.mockResolvedValue({ id: "user-1" })
    mocks.requireWorkspace.mockResolvedValue(undefined)
    mocks.checkRateLimit.mockResolvedValue(undefined)
    mocks.getKnowledgeOverview.mockResolvedValue(overview)
    mocks.searchBusinessKnowledge.mockResolvedValue({ query: "refund policy", results: [], indexedChunks: 0, sampled: false, tookMs: 1, embedding: { model: "local", dimensions: 1, provider: "local" }, note: "" })
    mocks.syncBusinessKnowledge.mockResolvedValue({ results: [], overview })
    mocks.addKnowledgeDocument.mockResolvedValue({ document: { id: "doc-1" }, overview })
    mocks.deleteKnowledgeDocument.mockResolvedValue(overview)
  })

  it("reads the overview as a member and never trusts a client business id", async () => {
    const response = await GET(new Request(`https://app.example/api/businesses/${BUSINESS_ID}/knowledge`), params)
    const body = (await response.json()) as { ok: boolean; data: typeof overview }
    expect(response.status).toBe(200)
    expect(body.data.businessId).toBe(BUSINESS_ID)
    expect(mocks.requireWorkspace).toHaveBeenCalledWith("user-1", "read")
    expect(mocks.getKnowledgeOverview).toHaveBeenCalledWith({
      businessId: BUSINESS_ID,
      actor: { kind: "user", id: "user-1" },
      userId: "user-1",
    })
  })

  it("passes a search query to the scoped service", async () => {
    const response = await search(request({ query: "refund policy" }, `https://app.example/api/businesses/${BUSINESS_ID}/knowledge/search`), params)
    expect(response.status).toBe(200)
    expect(mocks.requireWorkspace).toHaveBeenCalledWith("user-1", "read")
    expect(mocks.searchBusinessKnowledge).toHaveBeenCalledWith({
      businessId: BUSINESS_ID,
      actor: { kind: "user", id: "user-1" },
      userId: "user-1",
      query: "refund policy",
    })
    expect(mocks.checkRateLimit).toHaveBeenCalledWith(expect.objectContaining({ action: "knowledge_search", identifier: "user-1" }))
  })

  it("rejects a one-character search before doing any work", async () => {
    const response = await search(request({ query: "a" }, `https://app.example/api/businesses/${BUSINESS_ID}/knowledge/search`), params)
    expect(response.status).toBe(422)
    expect(mocks.searchBusinessKnowledge).not.toHaveBeenCalled()
  })

  it("syncs selected sources as an owner", async () => {
    const response = await sync(request({ sources: ["website", "seo_audit"] }, `https://app.example/api/businesses/${BUSINESS_ID}/knowledge/sync`), params)
    expect(response.status).toBe(200)
    expect(mocks.requireWorkspace).toHaveBeenCalledWith("user-1", "write")
    expect(mocks.syncBusinessKnowledge).toHaveBeenCalledWith({
      businessId: BUSINESS_ID,
      actor: { kind: "user", id: "user-1" },
      userId: "user-1",
      sources: ["website", "seo_audit"],
    })
  })

  it("adds an uploaded document through the service", async () => {
    const response = await upload(
      request(
        { title: "Refund policy", fileName: "refund.md", mimeType: "text/markdown", sizeBytes: 120, text: "Refunds are available for thirty days." },
        `https://app.example/api/businesses/${BUSINESS_ID}/knowledge/documents`,
      ),
      params,
    )
    expect(response.status).toBe(200)
    expect(mocks.requireWorkspace).toHaveBeenCalledWith("user-1", "write")
    expect(mocks.addKnowledgeDocument).toHaveBeenCalledWith({
      businessId: BUSINESS_ID,
      actor: { kind: "user", id: "user-1" },
      userId: "user-1",
      title: "Refund policy",
      fileName: "refund.md",
      mimeType: "text/markdown",
      sizeBytes: 120,
      text: "Refunds are available for thirty days.",
    })
  })

  it("removes one document by its server-issued id", async () => {
    const response = await DELETE(
      new Request(`https://app.example/api/businesses/${BUSINESS_ID}/knowledge/documents/doc-1`, { method: "DELETE" }),
      documentParams,
    )
    expect(response.status).toBe(200)
    expect(mocks.requireWorkspace).toHaveBeenCalledWith("user-1", "write")
    expect(mocks.deleteKnowledgeDocument).toHaveBeenCalledWith({
      businessId: BUSINESS_ID,
      actor: { kind: "user", id: "user-1" },
      userId: "user-1",
      documentId: "doc-1",
    })
  })

  it("surfaces a plan denial as a 402 with the server's code", async () => {
    mocks.getKnowledgeOverview.mockRejectedValue(
      new AppError("KNOWLEDGE_BASE_UNAVAILABLE", "The business knowledge base requires Scale or higher.", 402),
    )
    const response = await GET(new Request(`https://app.example/api/businesses/${BUSINESS_ID}/knowledge`), params)
    const body = (await response.json()) as { ok: boolean; error: { code: string } }
    expect(response.status).toBe(402)
    expect(body.ok).toBe(false)
    expect(body.error.code).toBe("KNOWLEDGE_BASE_UNAVAILABLE")
  })
})
