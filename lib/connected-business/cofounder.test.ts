import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))
vi.mock("@/lib/cofounder/conversation", () => ({
  createCofounderConversation: vi.fn(),
  getCofounderConversation: vi.fn(),
  getLatestConversationForProject: vi.fn(),
  listCofounderConversations: vi.fn(),
}))

import {
  findBusinessConversation,
  getBusinessConversation,
  listBusinessConversations,
  resolveBusinessConversation,
  startBusinessConversation,
} from "./cofounder"
import {
  createCofounderConversation,
  getCofounderConversation,
  getLatestConversationForProject,
  listCofounderConversations,
} from "@/lib/cofounder/conversation"
import type { CofounderConversationDoc } from "@/lib/cofounder/types"

function conversation(
  id: string,
  activeProjectId: string | null,
  messages: CofounderConversationDoc["messages"] = [],
): CofounderConversationDoc {
  return {
    id,
    userId: "u1",
    activeProjectId,
    messages,
    projectContextReferences: [],
    createdAt: 1,
    updatedAt: 1,
  }
}

const message = { id: "m1", role: "user" as const, content: "hello", at: 1 }

beforeEach(() => {
  vi.resetAllMocks()
})

describe("findBusinessConversation", () => {
  it("asks for the newest conversation that belongs to this project", async () => {
    const found = conversation("cc_1", "p1")
    vi.mocked(getLatestConversationForProject).mockResolvedValue(found)

    await expect(findBusinessConversation("u1", "p1")).resolves.toBe(found)
    expect(getLatestConversationForProject).toHaveBeenCalledWith("u1", "p1")
  })
})

describe("getBusinessConversation", () => {
  it("returns a conversation in this project", async () => {
    const found = conversation("cc_1", "p1", [message])
    vi.mocked(getCofounderConversation).mockResolvedValue(found)

    await expect(getBusinessConversation("u1", "p1", "cc_1")).resolves.toBe(found)
  })

  it("refuses a conversation from another project", async () => {
    vi.mocked(getCofounderConversation).mockResolvedValue(conversation("cc_2", "p2"))

    await expect(getBusinessConversation("u1", "p1", "cc_2")).resolves.toBeNull()
  })

  it("refuses a global conversation", async () => {
    vi.mocked(getCofounderConversation).mockResolvedValue(conversation("cc_3", null))

    await expect(getBusinessConversation("u1", "p1", "cc_3")).resolves.toBeNull()
  })
})

describe("startBusinessConversation", () => {
  it("reuses an empty thread instead of leaving another empty row behind", async () => {
    const empty = conversation("cc_1", "p1")
    vi.mocked(getLatestConversationForProject).mockResolvedValue(empty)

    await expect(startBusinessConversation("u1", "p1")).resolves.toBe(empty)
    expect(createCofounderConversation).not.toHaveBeenCalled()
  })

  it("creates a thread when the latest one already has turns", async () => {
    vi.mocked(getLatestConversationForProject).mockResolvedValue(
      conversation("cc_1", "p1", [message]),
    )
    const created = conversation("cc_2", "p1")
    vi.mocked(createCofounderConversation).mockResolvedValue(created)

    await expect(startBusinessConversation("u1", "p1")).resolves.toBe(created)
    expect(createCofounderConversation).toHaveBeenCalledWith("u1", "p1")
  })

  it("creates the first thread", async () => {
    vi.mocked(getLatestConversationForProject).mockResolvedValue(null)
    const created = conversation("cc_1", "p1")
    vi.mocked(createCofounderConversation).mockResolvedValue(created)

    await expect(startBusinessConversation("u1", "p1")).resolves.toBe(created)
  })
})

describe("resolveBusinessConversation", () => {
  it("uses the requested thread when it belongs to this project", async () => {
    const requested = conversation("cc_1", "p1", [message])
    vi.mocked(getCofounderConversation).mockResolvedValue(requested)

    await expect(resolveBusinessConversation("u1", "p1", "cc_1")).resolves.toBe(requested)
    expect(getLatestConversationForProject).not.toHaveBeenCalled()
  })

  it("ignores a thread from another project and falls back to this project's latest", async () => {
    vi.mocked(getCofounderConversation).mockResolvedValue(conversation("cc_2", "p2"))
    const latest = conversation("cc_1", "p1", [message])
    vi.mocked(getLatestConversationForProject).mockResolvedValue(latest)

    await expect(resolveBusinessConversation("u1", "p1", "cc_2")).resolves.toBe(latest)
  })

  it("creates a thread when this project has none", async () => {
    vi.mocked(getLatestConversationForProject).mockResolvedValue(null)
    const created = conversation("cc_1", "p1")
    vi.mocked(createCofounderConversation).mockResolvedValue(created)

    await expect(resolveBusinessConversation("u1", "p1")).resolves.toBe(created)
  })
})

describe("listBusinessConversations", () => {
  it("lists only this project's saved chats", async () => {
    const rows = [
      { id: "cc_1", title: "First", messageCount: 2, preview: "", createdAt: 1, updatedAt: 2 },
    ]
    vi.mocked(listCofounderConversations).mockResolvedValue(rows)

    await expect(listBusinessConversations("u1", "p1")).resolves.toBe(rows)
    expect(listCofounderConversations).toHaveBeenCalledWith("u1", { activeProjectId: "p1" })
  })
})
