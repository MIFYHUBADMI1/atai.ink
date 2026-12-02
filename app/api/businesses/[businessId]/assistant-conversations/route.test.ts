import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))

const mocks = vi.hoisted(() => ({
  requireUser: vi.fn(),
  requireWorkspace: vi.fn(),
  actorOf: vi.fn(() => ({ kind: "user", id: "member-1" })),
  resolveBusinessAnchorProject: vi.fn(),
  listAssistantConversations: vi.fn(),
  createAssistantConversation: vi.fn(),
}))

vi.mock("@/lib/auth/session", () => ({ requireUser: mocks.requireUser }))
vi.mock("@/lib/business/http", () => ({ requireWorkspace: mocks.requireWorkspace, actorOf: mocks.actorOf }))
vi.mock("@/lib/connected-business/anchor", () => ({
  resolveBusinessAnchorProject: mocks.resolveBusinessAnchorProject,
}))
vi.mock("@/lib/connected-business/assistant-conversations", () => ({
  listAssistantConversations: mocks.listAssistantConversations,
  createAssistantConversation: mocks.createAssistantConversation,
}))

import { GET, POST } from "./route"

const BUSINESS_ID = "biz-1"
const params = Promise.resolve({ businessId: BUSINESS_ID })

function getRequest(query = ""): Request {
  return new Request(`https://app.example/api/businesses/${BUSINESS_ID}/assistant-conversations${query}`)
}

function postRequest(body: unknown): Request {
  return new Request(`https://app.example/api/businesses/${BUSINESS_ID}/assistant-conversations`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  })
}

describe("assistant conversation list route", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.requireUser.mockResolvedValue({ id: "member-1" })
    mocks.requireWorkspace.mockResolvedValue(undefined)
    mocks.resolveBusinessAnchorProject.mockResolvedValue({ project: { id: "proj-1" }, ownerId: "owner-1" })
    mocks.listAssistantConversations.mockResolvedValue([{ id: "ac_1", title: "Pricing exits" }])
  })

  it("refuses a request without a kind instead of guessing an assistant", async () => {
    const res = await GET(getRequest(), { params })
    expect(res.status).toBe(422)
    expect(mocks.listAssistantConversations).not.toHaveBeenCalled()
  })

  it("lists the signed-in member's chats for this business and assistant", async () => {
    const res = await GET(getRequest("?kind=seo_specialist"), { params })
    const body = await res.json()
    expect(res.status).toBe(200)
    expect(body.data.conversations).toHaveLength(1)
    expect(mocks.listAssistantConversations).toHaveBeenCalledWith({
      userId: "member-1",
      businessId: BUSINESS_ID,
      kind: "seo_specialist",
    })
  })

  it("creates a chat for the caller, never for an id in the body", async () => {
    mocks.createAssistantConversation.mockResolvedValue({ id: "ac_new" })
    const res = await POST(postRequest({ kind: "analytics_team", userId: "someone-else" }), { params })
    expect(res.status).toBe(200)
    expect(mocks.createAssistantConversation).toHaveBeenCalledWith({
      userId: "member-1",
      businessId: BUSINESS_ID,
      kind: "analytics_team",
    })
  })
})
