import { beforeEach, describe, expect, it, vi } from "vitest"

/**
 * The screenshot fallback is a server-side capture, so the route must never
 * accept an address from the browser: the target is always the site Atai may
 * audit for this business.
 */

const { requireUser, requireWorkspace, resolveBusinessAnchorProject, auditableSiteUrl, previewSiteUrl, previewScreenshotFor } =
  vi.hoisted(() => ({
    requireUser: vi.fn(),
    requireWorkspace: vi.fn(),
    resolveBusinessAnchorProject: vi.fn(),
    auditableSiteUrl: vi.fn(),
    previewSiteUrl: vi.fn((site: { url: string }) => site.url),
    previewScreenshotFor: vi.fn(),
  }))

vi.mock("@/lib/auth/session", () => ({ requireUser }))
vi.mock("@/lib/business/http", () => ({
  requireWorkspace,
  actorOf: (user: { id: string }) => ({ kind: "user", id: user.id }),
}))
vi.mock("@/lib/connected-business/anchor", () => ({ resolveBusinessAnchorProject }))
vi.mock("@/lib/connected-business/site-url", () => ({ auditableSiteUrl, previewSiteUrl }))
vi.mock("@/lib/connected-business/preview-shot", () => ({ previewScreenshotFor }))

const route = await import("./route")

const params = { params: Promise.resolve({ businessId: "biz_1" }) }
const get = (query = "") => new Request(`http://localhost/api/businesses/biz_1/site-preview${query}`)

const project = { id: "p1", userId: "owner", name: "Acme" }

beforeEach(() => {
  vi.clearAllMocks()
  requireUser.mockResolvedValue({ id: "member" })
  requireWorkspace.mockResolvedValue({ enabled: true })
  resolveBusinessAnchorProject.mockResolvedValue({ project, ownerId: "owner" })
  auditableSiteUrl.mockResolvedValue({ url: "https://acme.com", source: "business-domain" })
  previewScreenshotFor.mockResolvedValue({ imageUrl: "https://shots.example/a.png", capturedAt: 1, cached: true })
})

describe("GET /api/businesses/[businessId]/site-preview", () => {
  it("returns the capture for the audited origin", async () => {
    const response = await route.GET(get("?path=/pricing"), params)
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.data.imageUrl).toBe("https://shots.example/a.png")
    expect(previewScreenshotFor).toHaveBeenCalledWith(
      expect.objectContaining({ businessId: "biz_1", userId: "member", origin: "https://acme.com", path: "/pricing" }),
    )
  })

  it("asks for a fresh capture only when the browser says so", async () => {
    await route.GET(get("?path=/&refresh=1"), params)

    expect(previewScreenshotFor).toHaveBeenCalledWith(expect.objectContaining({ refresh: true }))
  })

  it("refuses a business with no address Atai may audit", async () => {
    auditableSiteUrl.mockResolvedValue(null)

    const response = await route.GET(get("?path=/"), params)

    expect(response.status).toBe(409)
    expect(previewScreenshotFor).not.toHaveBeenCalled()
  })

  it("answers 404 for a non-member", async () => {
    resolveBusinessAnchorProject.mockRejectedValue(new Error("BUSINESS_NOT_FOUND: no membership"))

    const response = await route.GET(get("?path=/"), params)

    expect(response.status).toBe(404)
    expect(previewScreenshotFor).not.toHaveBeenCalled()
  })

  it("reports a failed capture instead of an image", async () => {
    previewScreenshotFor.mockResolvedValue(null)

    const response = await route.GET(get("?path=/"), params)
    const body = await response.json()

    expect(response.status).toBe(502)
    expect(body.error.code).toBe("PREVIEW_UNAVAILABLE")
  })
})
