import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))

vi.mock("@/lib/db/collections", async () => {
  const { fakeCollection } = await import("@/test/support/fake-collections")
  const conversations = fakeCollection()
  return {
    assistantConversationsCol: async () => conversations,
    __fakes: { conversations },
  }
})

import * as db from "@/lib/db/collections"
import { appendAssistantMessages, listAssistantConversations } from "./assistant-conversations"

type Fake = { docs: Record<string, unknown>[] }
const fakes = (db as unknown as { __fakes: { conversations: Fake } }).__fakes

function seed(overrides: Record<string, unknown> = {}) {
  fakes.conversations.docs.push({
    id: "ac_1",
    userId: "u1",
    businessId: "biz_1",
    kind: "seo_specialist",
    title: "New chat",
    messages: [],
    createdAt: 1,
    updatedAt: 1,
    ...overrides,
  })
}

describe("appendAssistantMessages", () => {
  beforeEach(() => {
    fakes.conversations.docs.length = 0
  })

  it("writes the title, preview and count with the turn, so a list is one row", async () => {
    seed()
    await appendAssistantMessages({
      id: "ac_1",
      userId: "u1",
      businessId: "biz_1",
      kind: "seo_specialist",
      messages: [
        { id: "m1", role: "user", content: "Why is /pricing exiting?", at: 2 },
        { id: "m2", role: "assistant", content: "The title tag is missing.", at: 3 },
      ],
    })

    const row = fakes.conversations.docs[0]
    expect(row.title).toBe("Why is /pricing exiting?")
    expect(row.preview).toBe("The title tag is missing.")
    expect(row.messageCount).toBe(2)

    const [summary] = await listAssistantConversations({ userId: "u1", businessId: "biz_1", kind: "seo_specialist" })
    expect(summary.title).toBe("Why is /pricing exiting?")
    expect(summary.preview).toBe("The title tag is missing.")
    expect(summary.messageCount).toBe(2)
  })

  it("keeps the name the founder gave the chat", async () => {
    seed({ title: "Pricing plan work" })
    await appendAssistantMessages({
      id: "ac_1",
      userId: "u1",
      businessId: "biz_1",
      kind: "seo_specialist",
      messages: [{ id: "m1", role: "user", content: "Another question", at: 2 }],
    })
    expect(fakes.conversations.docs[0].title).toBe("Pricing plan work")
  })

  it("skips a retried message that is already saved", async () => {
    seed({ messages: [{ id: "m1", role: "user", content: "Asked once", at: 2 }] })
    await appendAssistantMessages({
      id: "ac_1",
      userId: "u1",
      businessId: "biz_1",
      kind: "seo_specialist",
      messages: [{ id: "m1", role: "user", content: "Asked once", at: 2 }],
    })
    expect((fakes.conversations.docs[0].messages as unknown[]).length).toBe(1)
    expect(fakes.conversations.docs[0].messageCount).toBe(1)
  })

  it("refuses a row that belongs to another account", async () => {
    seed({ userId: "u2" })
    const result = await appendAssistantMessages({
      id: "ac_1",
      userId: "u1",
      businessId: "biz_1",
      kind: "seo_specialist",
      messages: [{ id: "m1", role: "user", content: "Hello", at: 2 }],
    })
    expect(result).toBeNull()
  })
})
