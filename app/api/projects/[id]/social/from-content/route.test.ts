import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  requireUser: vi.fn(),
  resolveScope: vi.fn(),
  getContent: vi.fn(),
  createPost: vi.fn(),
}))

vi.mock("@/lib/auth/session", () => ({ requireUser: mocks.requireUser }))
vi.mock("@/lib/social/project-scope", () => ({ resolveProjectSocialScope: mocks.resolveScope }))
vi.mock("@/lib/marketing/studio/market-service", () => ({ getMarketContent: mocks.getContent }))
vi.mock("@/lib/social/service", () => ({ createSocialPost: mocks.createPost }))

import { POST } from "./route"

const params = { params: Promise.resolve({ id: "proj_1" }) }
const request = (body: unknown) =>
  new Request("http://localhost/api/projects/proj_1/social/from-content", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  })

const content = {
  id: "content_1",
  projectId: "proj_1",
  kind: "image",
  title: "Launch image",
  body: "Ready to post",
  brief: { brief: "A launch brief" },
  media: { kind: "image", dataUrl: "data:image/png;base64,aGVsbG8=" },
}

beforeEach(() => {
  vi.clearAllMocks()
  mocks.requireUser.mockResolvedValue({ id: "user_1" })
  mocks.resolveScope.mockResolvedValue({ projectId: "proj_1", creditUserId: "user_1" })
  mocks.getContent.mockResolvedValue(content)
  mocks.createPost.mockResolvedValue({ id: "post_1" })
})

describe("social post from Studio content", () => {
  it("uses the creation body and attaches its generated image on publish", async () => {
    const response = await POST(request({ contentId: "content_1", mode: "publish", caption: "", platforms: ["instagram"] }), params)
    expect(response.status).toBe(201)
    expect(mocks.createPost).toHaveBeenCalledWith(
      expect.objectContaining({ projectId: "proj_1" }),
      expect.objectContaining({
        mode: "publish",
        caption: "A launch brief",
        platforms: ["instagram"],
        mediaUrls: ["data:image/png;base64,aGVsbG8="],
      }),
    )
  })

  it("does not store inline image data on a draft", async () => {
    await POST(request({ contentId: "content_1", mode: "draft", caption: "Draft caption", platforms: ["instagram"] }), params)
    expect(mocks.createPost).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ mode: "draft", caption: "Draft caption", mediaUrls: [] }),
    )
  })

  it("prefers a media URL supplied by the composer", async () => {
    await POST(
      request({
        contentId: "content_1",
        mode: "publish",
        caption: "Ready",
        platforms: ["instagram"],
        mediaUrls: ["https://cdn.example/video.mp4"],
      }),
      params,
    )
    expect(mocks.createPost).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ mediaUrls: ["https://cdn.example/video.mp4"] }),
    )
  })

  it("refuses a missing creation before creating a post", async () => {
    mocks.getContent.mockResolvedValue(null)
    const response = await POST(request({ contentId: "missing", mode: "publish", caption: "Ready", platforms: ["instagram"] }), params)
    expect(response.status).toBe(404)
    expect(mocks.createPost).not.toHaveBeenCalled()
  })
})
