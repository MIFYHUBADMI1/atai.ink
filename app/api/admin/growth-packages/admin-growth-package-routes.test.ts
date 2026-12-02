import { beforeEach, describe, expect, it, vi } from "vitest"

/**
 * The admin side of growth packages: the catalogue, the expert-post queue and
 * the two deliberate actions on a purchase.
 *
 * A refund gives credits back, so the reason is required at the route as well as
 * in the service — an admin action that moves money must not be one misclick.
 */

const {
  requireAdmin,
  listGrowthPackages,
  upsertGrowthPackage,
  listExpertPostQueue,
  packageView,
  purchaseView,
  refundGrowthPackagePurchase,
  setExpertPostState,
} = vi.hoisted(() => ({
  requireAdmin: vi.fn(),
  listGrowthPackages: vi.fn(),
  upsertGrowthPackage: vi.fn(),
  listExpertPostQueue: vi.fn(),
  packageView: vi.fn((pkg: { id: string }) => ({ id: pkg.id, name: "SEO & Visibility" })),
  purchaseView: vi.fn((purchase: { id: string }) => ({ id: purchase.id })),
  refundGrowthPackagePurchase: vi.fn(),
  setExpertPostState: vi.fn(),
}))

vi.mock("@/lib/auth/session", () => ({ requireAdmin }))
vi.mock("@/lib/growth-packages/catalog", () => ({ listGrowthPackages, upsertGrowthPackage }))
vi.mock("@/lib/growth-packages/purchases", () => ({
  listExpertPostQueue,
  packageView,
  purchaseView,
  refundGrowthPackagePurchase,
  setExpertPostState,
}))

const { AppError } = await import("@/lib/errors")
const catalogue = await import("./route")
const purchase = await import("./purchases/[purchaseId]/route")

const params = (purchaseId: string) => ({ params: Promise.resolve({ purchaseId }) })
const post = (body: unknown) =>
  new Request("http://localhost/api", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  })
const patch = (body: unknown) =>
  new Request("http://localhost/api", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  })

const validPackage = {
  kind: "seo_visibility",
  name: "SEO & Visibility",
  creditsPrice: 2500,
  blogPostCredits: 2,
}

beforeEach(() => {
  vi.clearAllMocks()
  requireAdmin.mockResolvedValue({ id: "admin_1" })
  listGrowthPackages.mockResolvedValue([{ id: "seo_visibility" }])
  listExpertPostQueue.mockResolvedValue([{ id: "gpp_2" }])
  upsertGrowthPackage.mockResolvedValue({ id: "seo_visibility", name: "SEO & Visibility" })
  refundGrowthPackagePurchase.mockResolvedValue({ id: "gpp_2" })
  setExpertPostState.mockResolvedValue({ id: "gpp_2" })
})

describe("GET /api/admin/growth-packages", () => {
  it("returns the whole catalogue plus the expert-post queue", async () => {
    const response = await catalogue.GET()
    const data = (await response.json()) as { data: { packages: unknown[]; expertPostQueue: unknown[] } }

    expect(response.status).toBe(200)
    expect(requireAdmin).toHaveBeenCalled()
    expect(listGrowthPackages).toHaveBeenCalledWith({ includeInactive: true })
    expect(data.data.packages).toHaveLength(1)
    expect(data.data.expertPostQueue).toHaveLength(1)
  })

  it("is closed to a non-admin", async () => {
    requireAdmin.mockRejectedValue(new AppError("FORBIDDEN", "Admin only.", 403))

    const response = await catalogue.GET()

    expect(response.status).toBe(403)
  })
})

describe("POST /api/admin/growth-packages", () => {
  it("saves a priced package", async () => {
    const response = await catalogue.POST(post(validPackage))

    expect(response.status).toBe(200)
    expect(upsertGrowthPackage).toHaveBeenCalledWith(validPackage)
  })

  it("refuses a package priced at zero", async () => {
    const response = await catalogue.POST(post({ ...validPackage, creditsPrice: 0 }))

    expect(response.status).toBe(422)
    expect(upsertGrowthPackage).not.toHaveBeenCalled()
  })

  it("refuses an unknown package kind", async () => {
    const response = await catalogue.POST(post({ ...validPackage, kind: "vibes" }))

    expect(response.status).toBe(422)
    expect(upsertGrowthPackage).not.toHaveBeenCalled()
  })
})

describe("PATCH /api/admin/growth-packages/purchases/[purchaseId]", () => {
  it("moves the expert post through its states", async () => {
    const response = await purchase.PATCH(patch({ action: "expert_post", state: "in_progress" }), params("gpp_2"))

    expect(response.status).toBe(200)
    expect(setExpertPostState).toHaveBeenCalledWith({
      purchaseId: "gpp_2",
      state: "in_progress",
      adminId: "admin_1",
    })
    expect(refundGrowthPackagePurchase).not.toHaveBeenCalled()
  })

  it("refuses an unknown expert-post state", async () => {
    const response = await purchase.PATCH(patch({ action: "expert_post", state: "vibes" }), params("gpp_2"))

    expect(response.status).toBe(422)
    expect(setExpertPostState).not.toHaveBeenCalled()
  })

  it("refunds with the admin's reason recorded", async () => {
    const response = await purchase.PATCH(
      patch({ action: "refund", reason: "The founder cancelled before the expert post started." }),
      params("gpp_2"),
    )

    expect(response.status).toBe(200)
    expect(refundGrowthPackagePurchase).toHaveBeenCalledWith({
      purchaseId: "gpp_2",
      adminId: "admin_1",
      reason: "The founder cancelled before the expert post started.",
    })
  })

  it("refuses a refund with no reason", async () => {
    const response = await purchase.PATCH(patch({ action: "refund", reason: "" }), params("gpp_2"))

    expect(response.status).toBe(422)
    expect(refundGrowthPackagePurchase).not.toHaveBeenCalled()
  })

  it("refuses an unknown action without touching a purchase", async () => {
    const response = await purchase.PATCH(patch({ action: "delete" }), params("gpp_2"))

    expect(response.status).toBe(422)
    expect(refundGrowthPackagePurchase).not.toHaveBeenCalled()
    expect(setExpertPostState).not.toHaveBeenCalled()
  })
})
