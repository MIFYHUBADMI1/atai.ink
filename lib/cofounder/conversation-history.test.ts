import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))
vi.mock("@/lib/store/id", () => ({ cryptoId: () => "new" }))

vi.mock("@/lib/db/collections", async () => {
  const { fakeCollection } = await import("@/test/support/fake-collections")
  const conversations = fakeCollection()
  const pendingActions = fakeCollection()
  return {
    cofounderConversationsCol: async () => conversations,
    cofounderPendingActionsCol: async () => pendingActions,
    __fakes: { conversations, pendingActions },
  }
})

import * as db from "@/lib/db/collections"
import {
  appendCofounderMessages,
  createCofounderConversation,
  deleteCofounderConversation,
  listCofounderConversations,
  renameCofounderConversation,
} from "./conversation"

type Fake = { docs: Record<string, unknown>[] }
const fakes = (db as unknown as { __fakes: { conversations: Fake; pendingActions: Fake } }).__fakes

function seed(overrides: Record<string, unknown> = {}) {
  const doc = {
    id: `cc_${fakes.conversations.docs.length}`,
    userId: "u1",
    messages: [
      { id: "m1", role: "user", content: "Why is my plan stuck?", at: 1 },
      { id: "m2", role: "assistant", content: "Because the build is waiting.", at: 2 },
    ],
    projectContextReferences: [],
    createdAt: 1,
    updatedAt: 10,
    ...overrides,
  }
  fakes.conversations.docs.push(doc)
  return doc
}

describe("listCofounderConversations", () => {
  beforeEach(() => {
    fakes.conversations.docs.length = 0
    fakes.pendingActions.docs.length = 0
  })

  it("names a chat from its first question and previews the last reply", async () => {
    seed()
    const [row] = await listCofounderConversations("u1")
    expect(row.title).toBe("Why is my plan stuck?")
    expect(row.preview).toBe("Because the build is waiting.")
    expect(row.messageCount).toBe(2)
  })

  it("never lists an empty chat or another account's chat", async () => {
    seed()
    seed({ id: "empty", messages: [] })
    seed({ id: "theirs", userId: "u2" })
    const rows = await listCofounderConversations("u1")
    expect(rows.map((row) => row.id)).toEqual(["cc_0"])
  })

  it("keeps scopes apart unless the caller asks for the global thread too", async () => {
    seed({ id: "global", activeProjectId: null, updatedAt: 5 })
    seed({ id: "project", activeProjectId: "proj_1", updatedAt: 6 })
    seed({ id: "other-project", activeProjectId: "proj_2", updatedAt: 7 })

    expect((await listCofounderConversations("u1")).map((row) => row.id)).toEqual(["global"])
    expect((await listCofounderConversations("u1", { activeProjectId: "proj_1" })).map((row) => row.id)).toEqual([
      "project",
    ])
    expect(
      (await listCofounderConversations("u1", { activeProjectId: "proj_1", includeGlobal: true })).map((row) => row.id),
    ).toEqual(["project", "global"])
  })

  it("puts the newest chat first", async () => {
    seed({ id: "old", updatedAt: 1 })
    seed({ id: "new", updatedAt: 99 })
    expect((await listCofounderConversations("u1")).map((row) => row.id)).toEqual(["new", "old"])
  })
})

describe("renameCofounderConversation", () => {
  beforeEach(() => {
    fakes.conversations.docs.length = 0
  })

  it("stores the name the founder chose and lists it", async () => {
    seed({ id: "cc_1" })
    expect(await renameCofounderConversation("cc_1", "u1", "  Pricing plan work  ")).toBe(true)
    const [row] = await listCofounderConversations("u1")
    expect(row.title).toBe("Pricing plan work")
  })

  it("refuses a blank name and another account's chat", async () => {
    seed({ id: "cc_1" })
    expect(await renameCofounderConversation("cc_1", "u1", "   ")).toBe(false)
    expect(await renameCofounderConversation("cc_1", "u2", "Mine now")).toBe(false)
  })
})

describe("deleteCofounderConversation", () => {
  beforeEach(() => {
    fakes.conversations.docs.length = 0
    fakes.pendingActions.docs.length = 0
  })

  it("removes the transcript and retires its pending approvals", async () => {
    seed({ id: "cc_1" })
    fakes.pendingActions.docs.push({ id: "pa_1", conversationId: "cc_1", status: "pending" })
    fakes.pendingActions.docs.push({ id: "pa_2", conversationId: "cc_other", status: "pending" })

    expect(await deleteCofounderConversation("cc_1", "u1")).toBe(true)

    expect(fakes.conversations.docs).toHaveLength(0)
    expect(fakes.pendingActions.docs.find((doc) => doc.id === "pa_1")?.status).toBe("expired")
    expect(fakes.pendingActions.docs.find((doc) => doc.id === "pa_2")?.status).toBe("pending")
  })

  it("answers false for a chat that is not the caller's", async () => {
    seed({ id: "cc_1", userId: "u2" })
    expect(await deleteCofounderConversation("cc_1", "u1")).toBe(false)
    expect(fakes.conversations.docs).toHaveLength(1)
  })
})

describe("createCofounderConversation", () => {
  beforeEach(() => {
    fakes.conversations.docs.length = 0
  })

  it("clears an abandoned empty chat in the same scope", async () => {
    fakes.conversations.docs.push({ id: "empty", userId: "u1", messages: [], activeProjectId: null })
    const created = await createCofounderConversation("u1")
    expect(created.id).toBe("cc_new")
    expect(fakes.conversations.docs.map((doc) => doc.id)).toEqual(["cc_new"])
  })
})

describe("appendCofounderMessages", () => {
  beforeEach(() => {
    fakes.conversations.docs.length = 0
  })

  it("writes the title, preview and count with the turn", async () => {
    seed({ id: "cc_1", messages: [], title: undefined, updatedAt: 1 })
    await appendCofounderMessages("cc_1", "u1", [
      { id: "m1", role: "user", content: "Why is my plan stuck?", at: 2 },
      { id: "m2", role: "assistant", content: "Because the build is waiting.", at: 3 },
    ])

    const row = fakes.conversations.docs[0]
    expect(row.title).toBe("Why is my plan stuck?")
    expect(row.preview).toBe("Because the build is waiting.")
    expect(row.messageCount).toBe(2)

    const [summary] = await listCofounderConversations("u1")
    expect(summary.title).toBe("Why is my plan stuck?")
    expect(summary.preview).toBe("Because the build is waiting.")
    expect(summary.messageCount).toBe(2)
  })

  it("keeps the name the founder gave the chat", async () => {
    seed({ id: "cc_1", title: "Plan work", messages: [] })
    await appendCofounderMessages("cc_1", "u1", [{ id: "m1", role: "user", content: "Another question", at: 2 }])
    expect(fakes.conversations.docs[0].title).toBe("Plan work")
  })

  it("skips a message that is already saved", async () => {
    seed({
      id: "cc_1",
      messages: [{ id: "m1", role: "user", content: "Asked once", at: 2 }],
    })
    await appendCofounderMessages("cc_1", "u1", [{ id: "m1", role: "user", content: "Asked once", at: 2 }])
    expect((fakes.conversations.docs[0].messages as unknown[]).length).toBe(1)
    expect(fakes.conversations.docs[0].messageCount).toBe(1)
  })

  it("ignores a conversation that is not the caller's", async () => {
    seed({ id: "cc_1", userId: "u2", messages: [] })
    await appendCofounderMessages("cc_1", "u1", [{ id: "m1", role: "user", content: "Hello", at: 2 }])
    expect((fakes.conversations.docs[0].messages as unknown[]).length).toBe(0)
  })
})
