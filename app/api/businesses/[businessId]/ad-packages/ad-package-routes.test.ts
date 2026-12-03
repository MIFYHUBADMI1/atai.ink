import { beforeEach, describe, expect, it, vi } from "vitest"

/**
 * Selling an ad package from the campaigns page.
 *
 * The package is the quotation: the request is created, the proposal is issued
 * at the package price and the existing ads ledger charges it. These tests pin
 * the route's half — the input it insists on, the permission it asks for, and
 * the fact that a shortfall arrives with both numbers instead of a bare 402.
 */

const {
  requireUser,
  requireWorkspace,
  listAdPackageOffers,
  listAdPackagePromotions,
  purchaseAdPackage,
  getAvailableCredits,
  getPricingPackage,
} = vi.hoisted(() => ({
  requireUser: vi.fn(),
  requireWorkspace: vi.fn(),
  listAdPackageOffers: vi.fn(),
  listAdPackagePromotions: vi.fn(),
  purchaseAdPackage: vi.fn(),
  getAvailableCredits: vi.fn(),
  getPricingPackage: vi.fn(),
}))

vi.mock("@/lib/auth/session", () => ({ requireUser }))
vi.mock("@/lib/business/http", () => ({
  requireWorkspace,
  actorOf: (user: { id: string }) => ({ kind: "user", id: user.id }),
}))
vi.mock("@/lib/connected-business/ads-packages", () => ({
  listAdPackageOffers,
  listAdPackagePromotions,
  purchaseAdPackage,
  adPackageRequestView: (request: { id: string; status: string }) => ({
    id: request.id,
    status: request.status,
    paid: request.status === "paid",
  }),
}))
vi.mock("@/lib/billing/credit-service", () => ({ getAvailableCredits }))
vi.mock("@/lib/marketing/ads/pricing", () => ({ getPricingPackage }))

const { AppError } = await import("@/lib/errors")
const list = await import("./route")
const purchase = await import("./[packageId]/purchase/route")

const params = <T extends Record<string, string>>(value: T) => ({ params: Promise.resolve(value) })
const post = (body: unknown) =>
  new Request("http://localhost/api", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  })

const offer = {
  id: "pkg_reach",
  name: "Reach Starter",
  description: "Two weeks of paid social, prepared and run by Atai.",
  durationDays: 14,
  creditsPrice: 9000,
  estimatedImpressionsMin: 20_000,
  estimatedImpressionsMax: 40_000,
  channels: ["Instagram"],
}

beforeEach(() => {
  vi.clearAllMocks()
  requireUser.mockResolvedValue({ id: "owner", email: "owner@acme.com" })
  requireWorkspace.mockResolvedValue({ enabled: true })
  listAdPackageOffers.mockResolvedValue([offer])
  listAdPackagePromotions.mockResolvedValue([])
  purchaseAdPackage.mockResolvedValue({ request: { id: "adr_1", status: "paid" }, package: offer })
  getAvailableCredits.mockResolvedValue(1000)
  getPricingPackage.mockResolvedValue({ id: "pkg_reach", active: true, creditsPrice: 9000 })
})

describe("GET /api/businesses/[businessId]/ad-packages", () => {
  it("lists the active packages for a member who can read", async () => {
    const response = await list.GET(new Request("http://localhost"), params({ businessId: "biz_1" }))

    expect(response.status).toBe(200)
    expect(requireWorkspace).toHaveBeenCalledWith("owner", "read")
    expect(listAdPackageOffers).toHaveBeenCalledWith({ businessId: "biz_1", actor: { kind: "user", id: "owner" } })
    expect(listAdPackagePromotions).toHaveBeenCalledWith({ businessId: "biz_1", actor: { kind: "user", id: "owner" } })
  })
})

describe("POST /api/businesses/[businessId]/ad-packages/[packageId]/purchase", () => {
  const body = { idempotencyKey: "idem_12345678", pitch: "We roast coffee for people who work from home." }

  it("buys as the signed-in member and returns the paid request", async () => {
    const response = await purchase.POST(post(body), params({ businessId: "biz_1", packageId: "pkg_reach" }))
    const data = (await response.json()) as { data: { request: { paid: boolean }; package: typeof offer } }

    expect(response.status).toBe(200)
    expect(requireWorkspace).toHaveBeenCalledWith("owner", "write")
    expect(purchaseAdPackage).toHaveBeenCalledWith({
      businessId: "biz_1",
      userId: "owner",
      packageId: "pkg_reach",
      pitch: body.pitch,
      idempotencyKey: "idem_12345678",
    })
    expect(data.data.request.paid).toBe(true)
    expect(data.data.package.name).toBe("Reach Starter")
  })

  it("refuses a pitch too short to brief a designer", async () => {
    const response = await purchase.POST(
      post({ ...body, pitch: "coffee" }),
      params({ businessId: "biz_1", packageId: "pkg_reach" }),
    )

    expect(response.status).toBe(422)
    expect(purchaseAdPackage).not.toHaveBeenCalled()
  })

  it("refuses a purchase without a request key", async () => {
    const response = await purchase.POST(
      post({ pitch: body.pitch }),
      params({ businessId: "biz_1", packageId: "pkg_reach" }),
    )

    expect(response.status).toBe(422)
    expect(purchaseAdPackage).not.toHaveBeenCalled()
  })

  it("turns a shortfall into a 402 with the price and the balance", async () => {
    purchaseAdPackage.mockRejectedValue(new AppError("INSUFFICIENT_CREDITS", "Not enough credits.", 402))
    getAvailableCredits.mockResolvedValue(1200)

    const response = await purchase.POST(post(body), params({ businessId: "biz_1", packageId: "pkg_reach" }))
    const payload = (await response.json()) as { error: { code: string; meta: { required: number; available: number } } }

    expect(response.status).toBe(402)
    expect(payload.error.code).toBe("INSUFFICIENT_CREDITS")
    expect(payload.error.meta).toMatchObject({ required: 9000, available: 1200 })
  })

  it("keeps a package purchase owner-only", async () => {
    purchaseAdPackage.mockRejectedValue(
      new AppError("BUSINESS_FORBIDDEN", "Only the business owner can buy an advertising package.", 403),
    )

    const response = await purchase.POST(post(body), params({ businessId: "biz_1", packageId: "pkg_reach" }))

    expect(response.status).toBe(403)
    expect(purchaseAdPackage).toHaveBeenCalledTimes(1)
  })
})
