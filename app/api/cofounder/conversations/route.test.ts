import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))

const mocks = vi.hoisted(() => ({
  requireUser: vi.fn(),
  rateLimit: vi.fn(),
  scopeAccess: vi.fn(),
  list: vi.fn(),
  create: vi.fn(),
}))

vi.mock("@/lib/auth/session", () => ({ requireUser: mocks.requireUser }))
vi.mock("@/lib/auth/rate-limit", () => ({ checkRateLimit: mocks.rateLimit }))
vi.mock("@/lib/connected-business/cofounder-scope", () => ({
  resolveCofounderScopeAccess: mocks.scopeAccess,
}))
vi.mock("@/lib/cofounder/conversation", () => ({
  listCofounderConversations: mocks.list,
  createCofounderConversation: mocks.create,
}))

import { GET, POST } from "./route"

function request(query = "", body?: unknown): Request {
  return new Request(`https://app.example/api/cofounder/conversations${query}`, {
    ...(body ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : {}),
  })
}

describe("co-founder conversation list route", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.requireUser.mockResolvedValue({ id: "u1" })
    mocks.rateLimit.mockResolvedValue(undefined)
    mocks.scopeAccess.mockResolvedValue({ scope: { kind: "none" }, currentSurface: "build" })
    mocks.list.mockResolvedValue([{ id: "cc_1", title: "Plan work" }])
  })

  it("lists the workspace-wide chats by default", async () => {
    const res = await GET(request())
    const body = await res.json()
    expect(res.status).toBe(200)
    expect(body.data.conversations).toHaveLength(1)
    expect(mocks.scopeAccess).toHaveBeenCalledWith({ id: "u1" }, { scope: { kind: "none" } })
    expect(mocks.list).toHaveBeenCalledWith("u1", { activeProjectId: null, includeGlobal: false })
  })

  it("authorises a project scope and lists that project's chats", async () => {
    mocks.scopeAccess.mockResolvedValue({ scope: { kind: "project", id: "proj_1" }, activeProjectId: "proj_1", currentSurface: "build" })
    await GET(request("?scope=project&scopeId=proj_1&includeGlobal=1"))
    expect(mocks.scopeAccess).toHaveBeenCalledWith({ id: "u1" }, { scope: { kind: "project", id: "proj_1" } })
    expect(mocks.list).toHaveBeenCalledWith("u1", { activeProjectId: "proj_1", includeGlobal: true })
  })

  it("refuses a business the caller cannot open", async () => {
    const { AppError } = await import("@/lib/errors")
    mocks.scopeAccess.mockRejectedValue(new AppError("BUSINESS_NOT_FOUND", "We couldn't find that business.", 404))
    const res = await GET(request("?scope=business&scopeId=biz_1"))
    expect(res.status).toBe(404)
    expect(mocks.list).not.toHaveBeenCalled()
  })

  it("starts a new chat in the scope's own pool", async () => {
    mocks.scopeAccess.mockResolvedValue({ scope: { kind: "project", id: "proj_1" }, activeProjectId: "proj_1", currentSurface: "build" })
    mocks.create.mockResolvedValue({ id: "cc_new", messages: [] })
    const res = await POST(request("", { scope: "project", scopeId: "proj_1" }))
    expect(res.status).toBe(200)
    expect(mocks.create).toHaveBeenCalledWith("u1", "proj_1")
  })

  it("starts a workspace-wide chat when no scope is given", async () => {
    mocks.create.mockResolvedValue({ id: "cc_new", messages: [] })
    await POST(request("", {}))
    expect(mocks.create).toHaveBeenCalledWith("u1", undefined)
  })
})
