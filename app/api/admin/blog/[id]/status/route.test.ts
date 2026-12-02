import { beforeEach, describe, expect, it, vi } from "vitest"

/**
 * Publishing an article from the admin editor.
 *
 * "Publish" must go through `publishArticle` — the same path an approved
 * founder post uses — so the IndexNow ping and the newsletter announcement are
 * never skipped by choosing a different button. Every other status change is a
 * plain status flip.
 */

const { requireAdmin, publishArticle, setArticleStatus, toAdminView } = vi.hoisted(() => ({
  requireAdmin: vi.fn(),
  publishArticle: vi.fn(),
  setArticleStatus: vi.fn(),
  toAdminView: vi.fn((article: { id: string; status: string }) => ({ id: article.id, status: article.status })),
}))

vi.mock("@/lib/auth/session", () => ({ requireAdmin }))
vi.mock("@/lib/blog/publish", () => ({ publishArticle }))
vi.mock("@/lib/blog/store", () => ({ setArticleStatus, toAdminView }))

const { AppError } = await import("@/lib/errors")
const status = await import("./route")

const params = (id: string) => ({ params: Promise.resolve({ id }) })
const post = (body: unknown) =>
  new Request("http://localhost/api", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }) as never

beforeEach(() => {
  vi.clearAllMocks()
  requireAdmin.mockResolvedValue({ id: "admin_1" })
  publishArticle.mockResolvedValue({
    article: { id: "art_1", status: "published" },
    indexing: { submitted: 1 },
    announcement: { status: "sent", recipients: 12 },
  })
  setArticleStatus.mockResolvedValue({ id: "art_1", status: "draft" })
})

describe("POST /api/admin/blog/[id]/status", () => {
  it("publishes through the one publish path and reports what it did", async () => {
    const response = await status.POST(post({ action: "publish" }), params("art_1"))
    const body = (await response.json()) as { data: { indexing: unknown; announcement: { status: string } } }

    expect(response.status).toBe(200)
    expect(publishArticle).toHaveBeenCalledWith("art_1", "admin_1")
    expect(setArticleStatus).not.toHaveBeenCalled()
    expect(body.data.announcement.status).toBe("sent")
    expect(body.data.indexing).toEqual({ submitted: 1 })
  })

  it("flips any other status without touching the newsletter", async () => {
    await status.POST(post({ action: "unpublish" }), params("art_1"))

    expect(setArticleStatus).toHaveBeenCalledWith("art_1", "unpublish", "admin_1", undefined)
    expect(publishArticle).not.toHaveBeenCalled()
  })

  it("refuses an unknown action", async () => {
    const response = await status.POST(post({ action: "vibes" }), params("art_1"))

    expect(response.status).toBe(422)
    expect(publishArticle).not.toHaveBeenCalled()
    expect(setArticleStatus).not.toHaveBeenCalled()
  })

  it("is closed to a non-admin", async () => {
    requireAdmin.mockRejectedValue(new AppError("FORBIDDEN", "Admin only.", 403))

    const response = await status.POST(post({ action: "publish" }), params("art_1"))

    expect(response.status).toBe(403)
    expect(publishArticle).not.toHaveBeenCalled()
  })
})
