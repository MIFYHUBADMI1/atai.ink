import { beforeEach, describe, expect, it, vi } from "vitest"

const { requireUser, requireWorkspace, requireBusinessAccess, readImageFile, uploadImageToImageKit, setBusinessLogo, release, usageInsert } =
  vi.hoisted(() => ({
    requireUser: vi.fn(),
    requireWorkspace: vi.fn(),
    requireBusinessAccess: vi.fn(),
    readImageFile: vi.fn(),
    uploadImageToImageKit: vi.fn(),
    setBusinessLogo: vi.fn(),
    release: vi.fn(async () => {}),
    usageInsert: vi.fn(async () => {}),
  }))

vi.mock("@/lib/auth/session", () => ({ requireUser }))
vi.mock("@/lib/business/http", () => ({
  requireWorkspace,
  actorOf: (user: { id: string }) => ({ kind: "user", id: user.id }),
}))
vi.mock("@/lib/business/access", () => ({ requireBusinessAccess }))
vi.mock("@/lib/business/service", () => ({ setBusinessLogo }))
vi.mock("@/lib/db/collections", () => ({ providerUsageCol: vi.fn(async () => ({ insertOne: usageInsert })) }))
vi.mock("@/lib/imagekit/validate-image", () => ({ readImageFile }))
vi.mock("@/lib/imagekit/upload", () => ({ uploadImageToImageKit }))
vi.mock("@/lib/auth/rate-limit", () => ({ checkRateLimit: vi.fn(async () => {}) }))
vi.mock("@/lib/api/ai-lease", () => ({ acquireAiLease: vi.fn(async () => release) }))

const logo = await import("./route")

const params = { params: Promise.resolve({ businessId: "biz_1" }) }

beforeEach(() => {
  vi.clearAllMocks()
  requireUser.mockResolvedValue({ id: "member" })
  requireWorkspace.mockResolvedValue({ enabled: true })
  requireBusinessAccess.mockResolvedValue({ role: "owner", business: { id: "biz_1" } })
  readImageFile.mockResolvedValue({
    name: "mark.png",
    type: "image/png",
    arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer,
  })
  uploadImageToImageKit.mockResolvedValue({
    fileId: "file_1",
    filePath: "/Atai/businesses/biz_1/logo/mark.png",
    url: "https://ik.imagekit.io/test/Atai/businesses/biz_1/logo/mark.png",
    width: 256,
    height: 256,
  })
  setBusinessLogo.mockResolvedValue({ id: "biz_1", name: "Acme", logoUrl: "https://ik.imagekit.io/test/logo.png" })
})

describe("business logo route", () => {
  it("uploads the mark and stores it on the business", async () => {
    const response = await logo.POST(new Request("http://localhost", { method: "POST" }), params)

    expect(response.status).toBe(200)
    expect(uploadImageToImageKit).toHaveBeenCalledWith(
      expect.objectContaining({
        fileName: "mark.png",
        mimeType: "image/png",
        folder: "/Atai/businesses/biz_1",
      }),
    )
    expect(setBusinessLogo).toHaveBeenCalledWith({
      businessId: "biz_1",
      actor: { kind: "user", id: "member" },
      logoUrl: "https://ik.imagekit.io/test/Atai/businesses/biz_1/logo/mark.png",
    })
    expect((await response.json()).data.logoUrl).toBe("https://ik.imagekit.io/test/logo.png")
  })

  it("releases the image lease after a successful upload", async () => {
    await logo.POST(new Request("http://localhost", { method: "POST" }), params)
    expect(release).toHaveBeenCalledTimes(1)
  })

  it("clears the mark", async () => {
    const response = await logo.DELETE(new Request("http://localhost", { method: "DELETE" }), params)

    expect(response.status).toBe(200)
    expect(setBusinessLogo).toHaveBeenCalledWith({
      businessId: "biz_1",
      actor: { kind: "user", id: "member" },
      logoUrl: null,
    })
  })

  it("requires a write-scoped workspace session", async () => {
    await logo.POST(new Request("http://localhost", { method: "POST" }), params)
    expect(requireWorkspace).toHaveBeenCalledWith("member", "write")
  })
})
