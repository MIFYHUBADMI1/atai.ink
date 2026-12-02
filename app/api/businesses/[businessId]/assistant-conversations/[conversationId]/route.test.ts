import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))

const mocks = vi.hoisted(() => ({
  requireUser: vi.fn(),
  requireWorkspace: vi.fn(),
  actorOf: vi.fn(() => ({ kind: "user", id: "member-1" })),
  resolveBusinessAnchorProject: vi.fn(),
  getAssistantConversation: vi.fn(),
  renameAssistantConversation: vi.fn(),
  deleteAssistantConversation: vi.fn(),
}))

vi.mock("@/lib/auth/session", () => ({ requireUser: mocks.requireUser }))
vi.mock("@/lib/business/http", () => ({ requireWorkspace: mocks.requireWorkspace, actorOf: mocks.actorOf }))
vi.mock("@/lib/connected-business/anchor", () => ({
  resolveBusinessAnchorProject: mocks.resolveBusinessAnchorProject,
}))
vi.mock("@/lib/connected-business/assistant-conversations", () => ({
  getAssistantConversation: mocks.getAssistantConversation,
  renameAssistantConversation: mocks.renameAssistantConversation,
  deleteAssistantConversation: mocks.deleteAssistantConversation,
}))

import { DELETE, GET, PATCH } from "./route"

const BUSINESS_ID = "biz-1"
const CONVERSATION_ID = "ac_1"
const params = Promise.resolve({ businessId: BUSINESS_ID, conversationId: CONVERSATION_ID })

function request(method: string, body?: unknown): Request {
  return new Request(
    `https://app.example/api/businesses/${BUSINESS_ID}/assistant-conversations/${CONVERSATION_ID}?kind=seo_specialist`,
    {
      method,
      ...(body ? { headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : {}),
    },
  )
}

describe("assistant conversation detail route", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.requireUser.mockResolvedValue({ id: "member-1" })
    mocks.requireWorkspace.mockResolvedValue(undefined)
    mocks.resolveBusinessAnchorProject.mockResolvedValue({ project: { id: "proj-1" }, ownerId: "owner-1" })
  })

  it("answers 404 for a chat that is not this member's", async () => {
    mocks.getAssistantConversation.mockResolvedValue(null)
    const res = await GET(request("GET"), { params })
    expect(res.status).toBe(404)
    expect(mocks.getAssistantConversation).toHaveBeenCalledWith({
      id: CONVERSATION_ID,
      userId: "member-1",
      businessId: BUSINESS_ID,
      kind: "seo_specialist",
    })
  })

  it("returns the transcript when it is theirs", async () => {
    mocks.getAssistantConversation.mockResolvedValue({ id: CONVERSATION_ID, messages: [] })
    const res = await GET(request("GET"), { params })
    expect(res.status).toBe(200)
  })

  it("rejects an empty rename instead of storing a blank title", async () => {
    const res = await PATCH(request("PATCH", { title: "   " }), { params })
    expect(res.status).toBe(422)
    expect(mocks.renameAssistantConversation).not.toHaveBeenCalled()
  })

  it("renames with the signed-in member's id", async () => {
    mocks.renameAssistantConversation.mockResolvedValue(true)
    const res = await PATCH(request("PATCH", { title: "Pricing page exits" }), { params })
    expect(res.status).toBe(200)
    expect(mocks.renameAssistantConversation).toHaveBeenCalledWith({
      id: CONVERSATION_ID,
      userId: "member-1",
      businessId: BUSINESS_ID,
      title: "Pricing page exits",
    })
  })

  it("answers 404 when the chat to delete is already gone", async () => {
    mocks.deleteAssistantConversation.mockResolvedValue(false)
    const res = await DELETE(request("DELETE"), { params })
    expect(res.status).toBe(404)
  })

  it("deletes only the member's own row", async () => {
    mocks.deleteAssistantConversation.mockResolvedValue(true)
    const res = await DELETE(request("DELETE"), { params })
    expect(res.status).toBe(200)
    expect(mocks.deleteAssistantConversation).toHaveBeenCalledWith({
      id: CONVERSATION_ID,
      userId: "member-1",
      businessId: BUSINESS_ID,
    })
  })
})
