import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  requireUser: vi.fn(),
  requireWorkspace: vi.fn(),
  scope: vi.fn(),
  create: vi.fn(),
}))

vi.mock("@/lib/auth/session", () => ({ requireUser: mocks.requireUser }))
vi.mock("@/lib/business/http", () => ({
  actorOf: (user: { id: string }) => ({ kind: "user", id: user.id }),
  requireWorkspace: mocks.requireWorkspace,
}))
vi.mock("@/lib/connected-business/social-scope", () => ({ resolveBusinessSocialScope: mocks.scope }))
vi.mock("@/lib/social/from-content", () => ({ createSocialPostFromContent: mocks.create }))

import { POST } from "./route"

const params = { params: Promise.resolve({ businessId: "biz_1" }) }
const request = (body: unknown) =>
  new Request("http://localhost/api/businesses/biz_1/social/from-content", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  })

beforeEach(() => {
  vi.clearAllMocks()
  mocks.requireUser.mockResolvedValue({ id: "user_1" })
  mocks.scope.mockResolvedValue({ ownerType: "business", ownerId: "biz_1", projectId: "proj_1" })
  mocks.create.mockResolvedValue({ id: "post_1" })
})

describe("business Studio → social bridge", () => {
  it("uses the business social scope and growth.publish permission", async () => {
    const response = await POST(
      request({ contentId: "content_1", mode: "publish", caption: "Ready", platforms: ["instagram"] }),
      params,
    )
    expect(response.status).toBe(201)
    expect(mocks.requireWorkspace).toHaveBeenCalledWith("user_1", "write")
    expect(mocks.scope).toHaveBeenCalledWith(expect.objectContaining({ permission: "growth.publish" }))
    expect(mocks.create).toHaveBeenCalledWith(
      expect.objectContaining({ ownerType: "business", ownerId: "biz_1" }),
      expect.objectContaining({ contentId: "content_1" }),
    )
  })

  it("returns 404 when the creation is missing", async () => {
    mocks.create.mockResolvedValue(null)
    const response = await POST(
      request({ contentId: "missing", mode: "publish", caption: "Ready", platforms: ["instagram"] }),
      params,
    )
    expect(response.status).toBe(404)
  })
})
