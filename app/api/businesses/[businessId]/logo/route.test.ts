import { beforeEach, describe, expect, it, vi } from "vitest"

const { requireUser, requireWorkspace, readImageFile, uploadImageToImageKit, setBusinessLogo, clearBusinessLogo, release } =
  vi.hoisted(() => ({
    requireUser: vi.fn(),
    requireWorkspace: vi.fn(),
    readImageFile: vi.fn(),
    uploadImageToImageKit: vi.fn(),
    setBusinessLogo: vi.fn(),
    clearBusinessLogo: vi.fn(),
    release: vi.fn(async () => {}),
  }))

vi.mock("@/lib/auth/session", () => ({ requireUser }))
vi.mock("@/lib/business/http", () => ({
  requireWorkspace,
  actorOf: (user: { id: string }) => ({ kind: "user", id: user.id }),
}))
vi.mock("@/lib/business/service", () => ({ setBusinessLogo, clearBusinessLogo }))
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
  setBusinessLogo.mockResolvedValue({ id: "biz_1", name: "Acme" })
  clearBusinessLogo.mockResolvedValue({ id: "biz_1", name: "Acme" })
})

describe("business logo route", () => {
  it("uploads the mark and stores it on the business", async () => {
    const response = await logo.POST(new Request("http://localhost", { method: "POST" }), params)

    expect(response.status).toBe(200)
    expect(uploadImageToImageKit).toHaveBeenCalledWith(
      expect.objectContaining({
        fileName: "mark.png",
        mimeType: "image/png",
        folder: "/Atai/businesses/biz_1/logo",
      }),
    )
    expect(setBusinessLogo).toHaveBeenCalledWith({
      businessId: "biz_1",
      actor: { kind: "user", id: "member" },
      logo: expect.objectContaining({
        url: "https://ik.imagekit.io/test/Atai/businesses/biz_1/logo/mark.png",
        mimeType: "image/png",
        size: 3,
      }),
    })
    expect((await response.json()).data.business.id).toBe("biz_1")
  })

  it("releases the image lease after a successful upload", async () => {
    await logo.POST(new Request("http://localhost", { method: "POST" }), params)
    expect(release).toHaveBeenCalledTimes(1)
  })

  it("clears the mark", async () => {
    const response = await logo.DELETE(new Request("http://localhost", { method: "DELETE" }), params)

    expect(response.status).toBe(200)
    expect(clearBusinessLogo).toHaveBeenCalledWith({
      businessId: "biz_1",
      actor: { kind: "user", id: "member" },
    })
  })

  it("requires a write-scoped workspace session", async () => {
    await logo.POST(new Request("http://localhost", { method: "POST" }), params)
    expect(requireWorkspace).toHaveBeenCalledWith("member", "write")
  })
})
