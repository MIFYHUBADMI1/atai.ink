import { beforeEach, describe, expect, it, vi } from "vitest"

/**
 * The Blog Studio's HTTP contract.
 *
 * These tests pin the promises the UI makes to the founder: the server decides
 * the status (a body that asks for "published" is not honoured), a save or a
 * delete only touches the caller's own post, and a refused submit carries the
 * service's status through unchanged so the studio can say why.
 */

const {
  requireUser,
  requireWorkspace,
  blogStudioSnapshot,
  createBusinessContribution,
  saveBusinessContribution,
  submitBusinessContribution,
  deleteBusinessContribution,
  auditBusinessContribution,
} = vi.hoisted(() => ({
  requireUser: vi.fn(),
  requireWorkspace: vi.fn(),
  blogStudioSnapshot: vi.fn(),
  createBusinessContribution: vi.fn(),
  saveBusinessContribution: vi.fn(),
  submitBusinessContribution: vi.fn(),
  deleteBusinessContribution: vi.fn(),
  auditBusinessContribution: vi.fn(),
}))

vi.mock("@/lib/auth/session", () => ({ requireUser }))
vi.mock("@/lib/business/http", () => ({
  requireWorkspace,
  actorOf: (user: { id: string }) => ({ kind: "user", id: user.id }),
}))
vi.mock("@/lib/connected-business/blog-studio", () => ({
  blogStudioSnapshot,
  createBusinessContribution,
  saveBusinessContribution,
  submitBusinessContribution,
  deleteBusinessContribution,
  auditBusinessContribution,
}))

const { AppError } = await import("@/lib/errors")
const studio = await import("./route")
const contribution = await import("./[contributionId]/route")
const submit = await import("./[contributionId]/submit/route")
const audit = await import("./[contributionId]/audit/route")

const params = <T extends Record<string, string>>(value: T) => ({ params: Promise.resolve(value) })
const post = (body: unknown) =>
  new Request("http://localhost/api", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  })

const article = {
  title: "How we doubled repeat orders",
  description: "One email, one segment, and a month of testing taught us what retention really costs.",
  body: "word ".repeat(200),
  category: "growth",
  tags: ["retention"],
}

const view = {
  id: "bct_1",
  status: "draft",
  title: article.title,
  slug: "how-we-doubled-repeat-orders",
  words: 200,
  creditCharged: false,
}

const json = async (response: Response) =>
  (await response.json()) as { ok: boolean; data?: unknown; error?: { code: string; meta?: Record<string, unknown> } }

beforeEach(() => {
  vi.clearAllMocks()
  requireUser.mockResolvedValue({ id: "member", email: "founder@acme.com" })
  requireWorkspace.mockResolvedValue({ enabled: true })
  blogStudioSnapshot.mockResolvedValue({ contributions: [], entitlements: { postCreditsRemaining: 1 }, categories: [] })
  createBusinessContribution.mockResolvedValue(view)
  saveBusinessContribution.mockResolvedValue(view)
  submitBusinessContribution.mockResolvedValue({ ...view, status: "in_review", creditCharged: true })
  deleteBusinessContribution.mockResolvedValue(undefined)
  auditBusinessContribution.mockResolvedValue({ score: 80, findings: [], wordCount: 200 })
})

describe("GET /api/businesses/[businessId]/blog", () => {
  it("reads the studio for the signed-in member", async () => {
    const response = await studio.GET(new Request("http://localhost"), params({ businessId: "biz_1" }))

    expect(response.status).toBe(200)
    expect(requireWorkspace).toHaveBeenCalledWith("member", "read")
    expect(blogStudioSnapshot).toHaveBeenCalledWith({ businessId: "biz_1", userId: "member" })
  })

  it("answers 404 for a business the caller cannot see", async () => {
    blogStudioSnapshot.mockRejectedValue(new AppError("BUSINESS_NOT_FOUND", "Not found.", 404))

    const response = await studio.GET(new Request("http://localhost"), params({ businessId: "biz_1" }))

    expect(response.status).toBe(404)
  })
})

describe("POST /api/businesses/[businessId]/blog", () => {
  it("saves the post as a draft owned by the member", async () => {
    const response = await studio.POST(post(article), params({ businessId: "biz_1" }))

    expect(response.status).toBe(200)
    expect(requireWorkspace).toHaveBeenCalledWith("member", "write")
    expect(createBusinessContribution).toHaveBeenCalledWith({
      businessId: "biz_1",
      userId: "member",
      authorEmail: "founder@acme.com",
      article: expect.objectContaining({ title: article.title, category: "growth" }),
    })
  })

  it("never lets the client choose the status", async () => {
    await studio.POST(post({ ...article, status: "published", featured: true }), params({ businessId: "biz_1" }))

    const input = createBusinessContribution.mock.calls[0][0]
    expect(input.article).not.toHaveProperty("status")
    expect(input.article).not.toHaveProperty("featured")
  })

  it("refuses a post with no real description", async () => {
    const response = await studio.POST(post({ ...article, description: "too short" }), params({ businessId: "biz_1" }))

    expect(response.status).toBe(422)
    expect(createBusinessContribution).not.toHaveBeenCalled()
  })

  it("passes a payment refusal through as a 402", async () => {
    createBusinessContribution.mockRejectedValue(
      new AppError("VALIDATION", "Buy a Growth Package before writing a post for the Atai blog.", 402),
    )

    const response = await studio.POST(post(article), params({ businessId: "biz_1" }))

    expect(response.status).toBe(402)
    expect((await json(response)).error?.code).toBe("VALIDATION")
  })
})

describe("PATCH and DELETE /api/businesses/[businessId]/blog/[contributionId]", () => {
  it("saves an edit as the member", async () => {
    const response = await contribution.PATCH(
      new Request("http://localhost", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...article, title: "A better title" }),
      }),
      params({ businessId: "biz_1", contributionId: "bct_1" }),
    )

    expect(response.status).toBe(200)
    expect(saveBusinessContribution).toHaveBeenCalledWith({
      businessId: "biz_1",
      userId: "member",
      contributionId: "bct_1",
      article: expect.objectContaining({ title: "A better title" }),
    })
  })

  it("refuses to edit a post that is already with the editor", async () => {
    saveBusinessContribution.mockRejectedValue(
      new AppError("VALIDATION", "This post is with the editor and cannot be changed.", 409),
    )

    const response = await contribution.PATCH(
      new Request("http://localhost", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(article),
      }),
      params({ businessId: "biz_1", contributionId: "bct_1" }),
    )

    expect(response.status).toBe(409)
  })

  it("deletes only a never-submitted draft", async () => {
    const response = await contribution.DELETE(
      new Request("http://localhost", { method: "DELETE" }),
      params({ businessId: "biz_1", contributionId: "bct_1" }),
    )

    expect(response.status).toBe(200)
    expect(deleteBusinessContribution).toHaveBeenCalledWith({
      businessId: "biz_1",
      userId: "member",
      contributionId: "bct_1",
    })
  })

  it("turns someone else's post into a 404, never a 403 with detail", async () => {
    deleteBusinessContribution.mockRejectedValue(new AppError("NOT_FOUND", "That post was not found.", 404))

    const response = await contribution.DELETE(
      new Request("http://localhost", { method: "DELETE" }),
      params({ businessId: "biz_1", contributionId: "bct_other" }),
    )

    expect(response.status).toBe(404)
  })
})

describe("POST /api/businesses/[businessId]/blog/[contributionId]/submit", () => {
  it("submits as the member and returns the in-review post", async () => {
    const response = await submit.POST(
      new Request("http://localhost", { method: "POST" }),
      params({ businessId: "biz_1", contributionId: "bct_1" }),
    )

    expect(response.status).toBe(200)
    expect(submitBusinessContribution).toHaveBeenCalledWith({
      businessId: "biz_1",
      userId: "member",
      contributionId: "bct_1",
    })
    expect(((await json(response)).data as { contribution: { status: string } }).contribution.status).toBe("in_review")
  })

  it("reports an empty package as a 402 the studio can explain", async () => {
    submitBusinessContribution.mockRejectedValue(
      new AppError("VALIDATION", "This package has no post credits left.", 402),
    )

    const response = await submit.POST(
      new Request("http://localhost", { method: "POST" }),
      params({ businessId: "biz_1", contributionId: "bct_1" }),
    )

    expect(response.status).toBe(402)
    expect((await json(response)).error?.code).toBe("VALIDATION")
  })

  it("refuses a post that is still too short to review", async () => {
    submitBusinessContribution.mockRejectedValue(new AppError("VALIDATION", "Add at least 300 words.", 422))

    const response = await submit.POST(
      new Request("http://localhost", { method: "POST" }),
      params({ businessId: "biz_1", contributionId: "bct_1" }),
    )

    expect(response.status).toBe(422)
  })
})

describe("GET /api/businesses/[businessId]/blog/[contributionId]/audit", () => {
  it("runs the audit for the owner's own post", async () => {
    const response = await audit.GET(
      new Request("http://localhost"),
      params({ businessId: "biz_1", contributionId: "bct_1" }),
    )

    expect(response.status).toBe(200)
    expect(requireWorkspace).toHaveBeenCalledWith("member", "read")
    expect(auditBusinessContribution).toHaveBeenCalledWith({
      businessId: "biz_1",
      userId: "member",
      contributionId: "bct_1",
    })
    expect((await json(response)).data).toMatchObject({ report: { score: 80 } })
  })

  it("turns someone else's post into a 404", async () => {
    auditBusinessContribution.mockRejectedValue(new AppError("NOT_FOUND", "That post was not found.", 404))

    const response = await audit.GET(
      new Request("http://localhost"),
      params({ businessId: "biz_1", contributionId: "bct_1" }),
    )

    expect(response.status).toBe(404)
  })
})
