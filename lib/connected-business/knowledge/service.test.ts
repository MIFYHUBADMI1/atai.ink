import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))

const fake = vi.hoisted(() => {
  type Row = Record<string, unknown>

  function matches(row: Row, filter: Record<string, unknown>): boolean {
    for (const [key, expected] of Object.entries(filter)) {
      if (key === "$or") {
        const clauses = expected as Record<string, unknown>[]
        if (!clauses.some((clause) => matches(row, clause))) return false
        continue
      }
      const actual = row[key]
      if (expected && typeof expected === "object" && !Array.isArray(expected)) {
        const operation = expected as Record<string, unknown>
        if ("$in" in operation) {
          if (!(operation.$in as unknown[]).includes(actual)) return false
          continue
        }
        if ("$nin" in operation) {
          if ((operation.$nin as unknown[]).includes(actual)) return false
          continue
        }
        if ("$exists" in operation) {
          if (Boolean(operation.$exists) !== (actual !== undefined)) return false
          continue
        }
        if (Object.keys(operation).length === 0) {
          if (actual !== expected) return false
          continue
        }
      }
      if (actual !== expected) return false
    }
    return true
  }

  function makeCollection(rows: Row[]) {
    return {
      find(filter: Record<string, unknown> = {}) {
        let result = rows.filter((row) => matches(row, filter))
        return {
          sort(spec: Record<string, number>) {
            const [field, direction] = Object.entries(spec)[0] ?? ["updatedAt", -1]
            result = [...result].sort((a, b) => {
              const av = a[field] as number | string | undefined
              const bv = b[field] as number | string | undefined
              if (av === bv) return 0
              return (av ?? 0) > (bv ?? 0) ? direction : -direction
            })
            return this
          },
          limit(count: number) {
            result = result.slice(0, count)
            return this
          },
          async toArray() {
            return result
          },
        }
      },
      async findOne(filter: Record<string, unknown>) {
        return rows.find((row) => matches(row, filter)) ?? null
      },
      async updateOne(
        filter: Record<string, unknown>,
        update: { $set?: Row; $setOnInsert?: Row },
        options?: { upsert?: boolean },
      ) {
        const index = rows.findIndex((row) => matches(row, filter))
        if (index >= 0) {
          rows[index] = { ...rows[index], ...(update.$set ?? {}) }
          return { matchedCount: 1, modifiedCount: 1 }
        }
        if (options?.upsert) {
          rows.push({ ...(update.$setOnInsert ?? {}), ...(update.$set ?? {}) })
          return { matchedCount: 0, modifiedCount: 0, upsertedCount: 1 }
        }
        return { matchedCount: 0, modifiedCount: 0 }
      },
      async insertMany(docs: Row[]) {
        rows.push(...docs)
        return { insertedCount: docs.length }
      },
      async deleteOne(filter: Record<string, unknown>) {
        const index = rows.findIndex((row) => matches(row, filter))
        if (index < 0) return { deletedCount: 0 }
        rows.splice(index, 1)
        return { deletedCount: 1 }
      },
      async deleteMany(filter: Record<string, unknown>) {
        const before = rows.length
        for (let index = rows.length - 1; index >= 0; index -= 1) {
          if (matches(rows[index], filter)) rows.splice(index, 1)
        }
        return { deletedCount: before - rows.length }
      },
      async countDocuments(filter: Record<string, unknown> = {}) {
        return rows.filter((row) => matches(row, filter)).length
      },
    }
  }

  return {
    documents: { rows: [] as Row[] },
    chunks: { rows: [] as Row[] },
    applications: { rows: [] as Row[] },
    audits: { rows: [] as Row[] },
    assistant: { rows: [] as Row[] },
    cofounder: { rows: [] as Row[] },
    makeCollection,
  }
})

const mocks = vi.hoisted(() => ({
  requireKnowledgeAccess: vi.fn(),
  requireBusinessAccess: vi.fn(),
}))

vi.mock("./access", () => ({ requireKnowledgeAccess: mocks.requireKnowledgeAccess }))
vi.mock("@/lib/business/access", () => ({ requireBusinessAccess: mocks.requireBusinessAccess }))
vi.mock("@/lib/db/collections", () => ({
  businessKnowledgeDocumentsCol: async () => fake.makeCollection(fake.documents.rows),
  businessKnowledgeChunksCol: async () => fake.makeCollection(fake.chunks.rows),
  connectedApplicationsCol: async () => fake.makeCollection(fake.applications.rows),
  seoAuditsCol: async () => fake.makeCollection(fake.audits.rows),
  assistantConversationsCol: async () => fake.makeCollection(fake.assistant.rows),
  cofounderConversationsCol: async () => fake.makeCollection(fake.cofounder.rows),
}))

import type { MirrorProject } from "@/lib/types/project"
import {
  addKnowledgeDocument,
  deleteKnowledgeDocument,
  searchBusinessKnowledge,
  syncBusinessKnowledge,
} from "./service"

const actor = { kind: "user" as const, id: "user-1" }
const business = { id: "biz-1", ownerId: "owner-1", name: "Shop" }
const project = {
  id: "project-1",
  userId: "owner-1",
  name: "Shop",
  mode: "scratch",
  state: "ready",
  createdAt: 1,
  updatedAt: 1,
  events: [],
  conversation: [],
  deployment: {},
  deploymentHistory: [],
  intake: { collectedAt: 1, objectives: [] },
} as unknown as MirrorProject

function seedAssistantConversation(input: { id: string; userId: string; title: string }) {
  fake.assistant.rows.push({
    id: input.id,
    userId: input.userId,
    businessId: "biz-1",
    kind: "seo_specialist",
    title: input.title,
    messages: [
      { id: "m1", role: "user", content: "Our refund policy is thirty days for annual plans." },
      { id: "m2", role: "assistant", content: "Keep the refund promise visible on the pricing page." },
    ],
    updatedAt: 2,
    createdAt: 1,
  })
}

describe("knowledge service", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    fake.documents.rows.length = 0
    fake.chunks.rows.length = 0
    fake.applications.rows.length = 0
    fake.audits.rows.length = 0
    fake.assistant.rows.length = 0
    fake.cofounder.rows.length = 0
    mocks.requireKnowledgeAccess.mockResolvedValue({ business, project, ownerId: "owner-1" })
    mocks.requireBusinessAccess.mockResolvedValue({ business, role: "owner" })
  })

  it("indexes a business note and returns it with a citation", async () => {
    await addKnowledgeDocument({
      businessId: "biz-1",
      actor,
      userId: "user-1",
      title: "Refund policy",
      text: "Refunds are available for thirty days. Annual plans follow the same policy.",
    })
    const result = await searchBusinessKnowledge({
      businessId: "biz-1",
      actor,
      userId: "user-1",
      query: "refund policy",
    })
    expect(result.results[0]?.title).toBe("Refund policy")
    expect(result.results[0]?.citation.source).toBe("note")
    expect(result.results[0]?.snippet).toContain("Refunds")
  })

  it("keeps a synced conversation private to the member who synced it", async () => {
    await addKnowledgeDocument({
      businessId: "biz-1",
      actor,
      userId: "owner-1",
      title: "Shared refund policy",
      text: "Our refund policy is thirty days for annual plans.",
    })
    seedAssistantConversation({ id: "conv-1", userId: "user-1", title: "My private refund chat" })
    seedAssistantConversation({ id: "conv-2", userId: "user-2", title: "Another member's refund chat" })

    const synced = await syncBusinessKnowledge({
      businessId: "biz-1",
      actor,
      userId: "user-1",
      sources: ["conversation"],
    })
    expect(synced.results[0]).toMatchObject({ source: "conversation", status: "ok", documents: 1 })

    const ownerView = await searchBusinessKnowledge({
      businessId: "biz-1",
      actor,
      userId: "user-1",
      query: "refund policy",
    })
    expect(ownerView.results.map((hit) => hit.title)).toContain("My private refund chat")

    const otherMember = await searchBusinessKnowledge({
      businessId: "biz-1",
      actor: { kind: "user", id: "user-2" },
      userId: "user-2",
      query: "refund policy",
    })
    const titles = otherMember.results.map((hit) => hit.title)
    expect(titles).toContain("Shared refund policy")
    expect(titles).not.toContain("My private refund chat")
    expect(titles).not.toContain("Another member's refund chat")
  })

  it("re-syncs a source instead of duplicating it", async () => {
    seedAssistantConversation({ id: "conv-1", userId: "user-1", title: "Refund chat" })
    await syncBusinessKnowledge({ businessId: "biz-1", actor, userId: "user-1", sources: ["conversation"] })
    await syncBusinessKnowledge({ businessId: "biz-1", actor, userId: "user-1", sources: ["conversation"] })
    expect(fake.documents.rows.filter((row) => row.source === "conversation")).toHaveLength(1)
    expect(fake.chunks.rows.length).toBeGreaterThan(0)
  })

  it("lets a member remove their own private document without business.manage", async () => {
    seedAssistantConversation({ id: "conv-1", userId: "user-1", title: "Refund chat" })
    await syncBusinessKnowledge({ businessId: "biz-1", actor, userId: "user-1", sources: ["conversation"] })
    const privateDoc = fake.documents.rows.find((row) => row.source === "conversation")
    expect(privateDoc).toBeTruthy()

    await deleteKnowledgeDocument({
      businessId: "biz-1",
      actor,
      userId: "user-1",
      documentId: String(privateDoc?.id),
    })
    expect(mocks.requireBusinessAccess).not.toHaveBeenCalled()
    expect(fake.documents.rows.some((row) => row.source === "conversation")).toBe(false)
  })
})
