import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))

const mocks = vi.hoisted(() => ({
  requireUser: vi.fn(),
  rateLimit: vi.fn(),
  get: vi.fn(),
  rename: vi.fn(),
  remove: vi.fn(),
}))

vi.mock("@/lib/auth/session", () => ({ requireUser: mocks.requireUser }))
vi.mock("@/lib/auth/rate-limit", () => ({ checkRateLimit: mocks.rateLimit }))
vi.mock("@/lib/cofounder/conversation", () => ({
  getCofounderConversation: mocks.get,
  renameCofounderConversation: mocks.rename,
  deleteCofounderConversation: mocks.remove,
}))

import { DELETE, GET, PATCH } from "./route"

const params = Promise.resolve({ conversationId: "cc_1" })

function request(method: string, body?: unknown): Request {
  return new Request("https://app.example/api/cofounder/conversations/cc_1", {
    method,
    ...(body ? { headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : {}),
  })
}

describe("co-founder conversation detail route", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.requireUser.mockResolvedValue({ id: "u1" })
    mocks.rateLimit.mockResolvedValue(undefined)
  })

  it("answers 404 for a chat that is not the caller's", async () => {
    mocks.get.mockResolvedValue(null)
    const res = await GET(request("GET"), { params })
    expect(res.status).toBe(404)
    expect(mocks.get).toHaveBeenCalledWith("cc_1", "u1")
  })

  it("returns the transcript when it is theirs", async () => {
    mocks.get.mockResolvedValue({ id: "cc_1", messages: [] })
    const res = await GET(request("GET"), { params })
    expect(res.status).toBe(200)
  })

  it("refuses a blank rename", async () => {
    const res = await PATCH(request("PATCH", { title: "  " }), { params })
    expect(res.status).toBe(422)
    expect(mocks.rename).not.toHaveBeenCalled()
  })

  it("renames with the signed-in account", async () => {
    mocks.rename.mockResolvedValue(true)
    const res = await PATCH(request("PATCH", { title: "Plan work" }), { params })
    expect(res.status).toBe(200)
    expect(mocks.rename).toHaveBeenCalledWith("cc_1", "u1", "Plan work")
  })

  it("answers 404 when the chat to delete is gone", async () => {
    mocks.remove.mockResolvedValue(false)
    const res = await DELETE(request("DELETE"), { params })
    expect(res.status).toBe(404)
  })

  it("deletes the caller's own chat", async () => {
    mocks.remove.mockResolvedValue(true)
    const res = await DELETE(request("DELETE"), { params })
    expect(res.status).toBe(200)
    expect(mocks.remove).toHaveBeenCalledWith("cc_1", "u1")
  })
})
