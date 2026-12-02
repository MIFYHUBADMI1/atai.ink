import { beforeEach, describe, expect, it, vi } from "vitest"

/**
 * The editorial queue's HTTP contract.
 *
 * Approval goes through the service that publishes via the one publish path,
 * so the route must hand back what that path actually did (indexing and the
 * newsletter announcement) instead of a bare "approved". Rejection carries the
 * editor's reason, and an unknown action never reaches the service.
 */

const { requireAdmin, reviewQueue, reviewContribution } = vi.hoisted(() => ({
  requireAdmin: vi.fn(),
  reviewQueue: vi.fn(),
  reviewContribution: vi.fn(),
}))

vi.mock("@/lib/auth/session", () => ({ requireAdmin }))
vi.mock("@/lib/connected-business/blog-studio", () => ({ reviewQueue, reviewContribution }))

const { AppError } = await import("@/lib/errors")
const queue = await import("./route")
const review = await import("./[contributionId]/route")

const params = (contributionId: string) => ({ params: Promise.resolve({ contributionId }) })
const patch = (body: unknown) =>
  new Request("http://localhost/api", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  })

const reviewed = {
  contribution: { id: "bct_1", status: "approved", title: "How we doubled repeat orders" },
  article: { id: "art_1", slug: "how-we-doubled-repeat-orders" },
  indexing: { submitted: 1 },
  announcement: { status: "sent", recipients: 120 },
}

beforeEach(() => {
  vi.clearAllMocks()
  requireAdmin.mockResolvedValue({ id: "admin_1", email: "editor@atai.ink" })
  reviewQueue.mockResolvedValue([{ id: "bct_1", status: "in_review", businessName: "Acme" }])
  reviewContribution.mockResolvedValue(reviewed)
})

describe("GET /api/admin/blog/contributions", () => {
  it("returns the posts waiting for an editor", async () => {
    const response = await queue.GET()

    expect(response.status).toBe(200)
    expect(requireAdmin).toHaveBeenCalled()
    expect(reviewQueue).toHaveBeenCalled()
  })

  it("is closed to a non-admin", async () => {
    requireAdmin.mockRejectedValue(new AppError("FORBIDDEN", "Admin only.", 403))

    const response = await queue.GET()

    expect(response.status).toBe(403)
  })
})

describe("PATCH /api/admin/blog/contributions/[contributionId]", () => {
  it("approves as the signed-in editor and returns what publishing did", async () => {
    const response = await review.PATCH(patch({ action: "approve" }), params("bct_1"))
    const body = (await response.json()) as {
      data: { indexing: unknown; announcement: { status: string } }
    }

    expect(response.status).toBe(200)
    expect(reviewContribution).toHaveBeenCalledWith({
      contributionId: "bct_1",
      adminId: "admin_1",
      action: "approve",
      note: undefined,
    })
    expect(body.data.announcement.status).toBe("sent")
    expect(body.data.indexing).toEqual({ submitted: 1 })
  })

  it("sends a post back with the editor's reason", async () => {
    reviewContribution.mockResolvedValue({ ...reviewed, contribution: { ...reviewed.contribution, status: "rejected" } })

    await review.PATCH(patch({ action: "reject", note: "Add one concrete number to the results section." }), params("bct_1"))

    expect(reviewContribution).toHaveBeenCalledWith({
      contributionId: "bct_1",
      adminId: "admin_1",
      action: "reject",
      note: "Add one concrete number to the results section.",
    })
  })

  it("refuses an action that is not approve or reject, without calling the service", async () => {
    const response = await review.PATCH(patch({ action: "publish" }), params("bct_1"))

    expect(response.status).toBe(422)
    expect(reviewContribution).not.toHaveBeenCalled()
  })

  it("passes the service's reason for a too-short rejection note", async () => {
    reviewContribution.mockRejectedValue(
      new AppError("VALIDATION", "Tell the founder what to change (at least 10 characters).", 422),
    )

    const response = await review.PATCH(patch({ action: "reject", note: "no" }), params("bct_1"))

    expect(response.status).toBe(422)
  })

  it("answers 409 when the post was already reviewed in another tab", async () => {
    reviewContribution.mockRejectedValue(new AppError("VALIDATION", "Only a post in review can be approved.", 409))

    const response = await review.PATCH(patch({ action: "approve" }), params("bct_1"))

    expect(response.status).toBe(409)
  })

  it("answers 404 for a contribution that does not exist", async () => {
    reviewContribution.mockRejectedValue(new AppError("NOT_FOUND", "That post was not found.", 404))

    const response = await review.PATCH(patch({ action: "approve" }), params("bct_missing"))

    expect(response.status).toBe(404)
  })
})
