import { beforeEach, describe, expect, it, vi } from "vitest"

/**
 * Buying a growth package with Atai Credits.
 *
 * Reading is free and shows the catalogue; buying is the acting member's
 * charge. The route's job is small and exact: insist on a request key, pass the
 * actor through, and turn a shortfall into a 402 that names both numbers.
 */

const {
  requireUser,
  requireWorkspace,
  growthPackageOverview,
  purchasePackageForBusiness,
  getAvailableCredits,
  getGrowthPackage,
} = vi.hoisted(() => ({
  requireUser: vi.fn(),
  requireWorkspace: vi.fn(),
  growthPackageOverview: vi.fn(),
  purchasePackageForBusiness: vi.fn(),
  getAvailableCredits: vi.fn(),
  getGrowthPackage: vi.fn(),
}))

vi.mock("@/lib/auth/session", () => ({ requireUser }))
vi.mock("@/lib/business/http", () => ({
  requireWorkspace,
  actorOf: (user: { id: string }) => ({ kind: "user", id: user.id }),
}))
vi.mock("@/lib/connected-business/growth-packages", () => ({ growthPackageOverview, purchasePackageForBusiness }))
vi.mock("@/lib/billing/credit-service", () => ({ getAvailableCredits }))
vi.mock("@/lib/growth-packages/catalog", () => ({ getGrowthPackage }))

const { AppError } = await import("@/lib/errors")
const catalogue = await import("./route")
const purchase = await import("./[packageId]/purchase/route")

const params = <T extends Record<string, string>>(value: T) => ({ params: Promise.resolve(value) })
const post = (body: unknown) =>
  new Request("http://localhost/api", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  })

beforeEach(() => {
  vi.clearAllMocks()
  requireUser.mockResolvedValue({ id: "member" })
  requireWorkspace.mockResolvedValue({ enabled: true })
  growthPackageOverview.mockResolvedValue({ packages: [], purchases: [], entitlements: {} })
  purchasePackageForBusiness.mockResolvedValue({ id: "gpp_1", status: "paid" })
  getAvailableCredits.mockResolvedValue(0)
  getGrowthPackage.mockResolvedValue({ id: "seo_visibility", creditsPrice: 2500 })
})

describe("GET /api/businesses/[businessId]/growth-packages", () => {
  it("shows the catalogue and this business's purchases", async () => {
    const response = await catalogue.GET(new Request("http://localhost"), params({ businessId: "biz_1" }))

    expect(response.status).toBe(200)
    expect(requireWorkspace).toHaveBeenCalledWith("member", "read")
    expect(growthPackageOverview).toHaveBeenCalledWith({ businessId: "biz_1", actor: { kind: "user", id: "member" } })
  })
})

describe("POST /api/businesses/[businessId]/growth-packages/[packageId]/purchase", () => {
  it("charges the acting member and returns the purchase", async () => {
    const response = await purchase.POST(
      post({ idempotencyKey: "idem_12345678" }),
      params({ businessId: "biz_1", packageId: "seo_visibility" }),
    )

    expect(response.status).toBe(200)
    expect(requireWorkspace).toHaveBeenCalledWith("member", "write")
    expect(purchasePackageForBusiness).toHaveBeenCalledWith({
      businessId: "biz_1",
      actor: { kind: "user", id: "member" },
      packageId: "seo_visibility",
      idempotencyKey: "idem_12345678",
    })
  })

  it("refuses a purchase without a request key", async () => {
    const response = await purchase.POST(post({}), params({ businessId: "biz_1", packageId: "seo_visibility" }))

    expect(response.status).toBe(422)
    expect(purchasePackageForBusiness).not.toHaveBeenCalled()
  })

  it("turns a shortfall into a 402 with the price and the balance", async () => {
    purchasePackageForBusiness.mockRejectedValue(new AppError("INSUFFICIENT_CREDITS", "Not enough credits.", 402))
    getAvailableCredits.mockResolvedValue(400)

    const response = await purchase.POST(
      post({ idempotencyKey: "idem_12345678" }),
      params({ businessId: "biz_1", packageId: "seo_visibility" }),
    )
    const payload = (await response.json()) as { error: { code: string; meta: { required: number; available: number } } }

    expect(response.status).toBe(402)
    expect(payload.error.meta).toMatchObject({ required: 2500, available: 400 })
  })
})
