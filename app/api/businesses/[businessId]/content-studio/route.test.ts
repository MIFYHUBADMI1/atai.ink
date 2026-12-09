import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  requireUser: vi.fn(),
  requireWorkspace: vi.fn(),
  resolveAnchor: vi.fn(),
  getStudio: vi.fn(),
  postStudio: vi.fn(),
  deleteStudio: vi.fn(),
}))

vi.mock("@/lib/api/ai-protection", () => ({
  withAiProtection: (_kind: string, handler: (...args: never[]) => unknown) => handler,
}))
vi.mock("@/lib/auth/session", () => ({ requireUser: mocks.requireUser }))
vi.mock("@/lib/business/http", () => ({
  actorOf: (user: { id: string }) => ({ kind: "user", id: user.id }),
  requireWorkspace: mocks.requireWorkspace,
}))
vi.mock("@/lib/connected-business/anchor", () => ({ resolveBusinessAnchorProject: mocks.resolveAnchor }))
vi.mock("@/lib/marketing/studio/api", () => ({
  getMarketStudioResponse: mocks.getStudio,
  postMarketStudioResponse: mocks.postStudio,
  deleteMarketStudioResponse: mocks.deleteStudio,
}))

import { GET, POST } from "./route"

const params = { params: Promise.resolve({ businessId: "biz_1" }) }
const request = (body: unknown) =>
  new Request("http://localhost/api/businesses/biz_1/content-studio", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  })

beforeEach(() => {
  vi.clearAllMocks()
  mocks.requireUser.mockResolvedValue({ id: "user_1" })
  mocks.resolveAnchor.mockResolvedValue({ project: { id: "proj_1" }, ownerId: "owner_1" })
  mocks.getStudio.mockResolvedValue(Response.json({ ok: true }))
  mocks.postStudio.mockResolvedValue(Response.json({ ok: true }, { status: 201 }))
})

describe("connected-business Studio API", () => {
  it("reads through the anchor project after a growth.read check", async () => {
    const response = await GET(new Request("http://localhost/api/businesses/biz_1/content-studio"), params)
    expect(response.status).toBe(200)
    expect(mocks.requireWorkspace).toHaveBeenCalledWith("user_1", "read")
    expect(mocks.resolveAnchor).toHaveBeenCalledWith(expect.objectContaining({ permission: "growth.read" }))
    expect(mocks.getStudio).toHaveBeenCalledWith(
      expect.objectContaining({ userId: "user_1", projectId: "proj_1" }),
    )
  })

  it("publishes through the same handlers with the business plan owner", async () => {
    const response = await POST(request({ action: "generate", kind: "copy", brief: "Launch" }), params)
    expect(response.status).toBe(201)
    expect(mocks.requireWorkspace).toHaveBeenCalledWith("user_1", "write")
    expect(mocks.resolveAnchor).toHaveBeenCalledWith(expect.objectContaining({ permission: "growth.publish" }))
    expect(mocks.postStudio).toHaveBeenCalledWith(
      expect.objectContaining({ userId: "user_1", projectId: "proj_1", planOwnerId: "owner_1" }),
    )
  })
})
