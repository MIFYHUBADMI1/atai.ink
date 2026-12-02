import { beforeEach, describe, expect, it, vi } from "vitest"

/**
 * The growth-package purchase is the one place a package becomes an
 * entitlement, so these tests drive the real service on the in-memory Mongo
 * mock: the row is written before the charge (a row on file always means paid),
 * a failed charge removes it, and a repeated request key returns the purchase
 * that already exists instead of charging twice.
 */

vi.mock("server-only", () => ({}))

const { mongo, consumeCredits, getGrowthPackage, notifyPackagePurchase, subscribeNewsletter, usersFindOne } =
  await vi.hoisted(async () => {
    const { createMongoMock } = await import("@/lib/blog/test-support/mongo-mock")
    let counter = 0
    return {
      mongo: createMongoMock(),
      consumeCredits: vi.fn(async () => ({ success: true, balance: 0 })),
      getGrowthPackage: vi.fn(),
      notifyPackagePurchase: vi.fn(async () => undefined),
      subscribeNewsletter: vi.fn(async () => ({ alreadySubscribed: false })),
      usersFindOne: vi.fn(),
      nextId: () => `test${(counter += 1)}`,
    }
  })

vi.mock("@/lib/db/growth-package-collections", () => ({
  growthPackagePurchasesCol: async () => mongo.collection("growth_package_purchases"),
  ensureGrowthPackageIndexes: async () => undefined,
}))
vi.mock("@/lib/billing/credit-service", () => ({ consumeCredits, grantCredits: vi.fn() }))
vi.mock("./catalog", () => ({
  getGrowthPackage,
  activeGrowthPackage: vi.fn(),
}))
vi.mock("./notify", () => ({ notifyPackagePurchase }))
vi.mock("@/lib/blog/store", () => ({ subscribeNewsletter }))
vi.mock("@/lib/db/collections", () => ({
  usersCol: async () => ({ findOne: usersFindOne }),
}))
vi.mock("@/lib/store/store", () => ({ cryptoId: () => Math.random().toString(36).slice(2, 12) }))
vi.mock("@/lib/logging/logger", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }))

import { businessDaysFrom, purchaseGrowthPackage, purchaseView } from "./purchases"
import { AppError } from "@/lib/errors"
import type { GrowthPackageDoc, GrowthPackagePurchaseDoc } from "@/lib/types/growth-packages"

const WED = Date.UTC(2026, 0, 7, 12, 0, 0) // Wednesday 7 Jan 2026
const FRI = Date.UTC(2026, 0, 9, 12, 0, 0)
const SAT = Date.UTC(2026, 0, 10, 12, 0, 0)

function iso(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10)
}

describe("businessDaysFrom", () => {
  it("skips the weekend", () => {
    expect(iso(businessDaysFrom(WED, 2))).toBe("2026-01-09") // Wed + 2 → Fri
    expect(iso(businessDaysFrom(FRI, 2))).toBe("2026-01-13") // Fri + 2 → Tue
    expect(iso(businessDaysFrom(SAT, 1))).toBe("2026-01-12") // Sat + 1 → Mon
  })

  it("returns the same moment for a zero-day window", () => {
    expect(businessDaysFrom(WED, 0)).toBe(WED)
    expect(businessDaysFrom(WED, -3)).toBe(WED)
  })
})

function purchase(overrides: Partial<GrowthPackagePurchaseDoc>): GrowthPackagePurchaseDoc {
  return {
    _id: { toString: () => "x" } as GrowthPackagePurchaseDoc["_id"],
    id: "gpp_1",
    packageId: "gpk_1",
    kind: "seo_visibility",
    packageName: "SEO & Visibility Package",
    businessId: "biz_1",
    projectId: "prj_1",
    paidByUserId: "usr_1",
    creditsPrice: 12_000,
    blogPostCredits: 5,
    blogPostCreditsUsed: 0,
    expertPostIncluded: true,
    expertPostState: "queued",
    expertPostDueAt: FRI,
    expertPostDeliveredAt: null,
    status: "paid",
    idempotencyKey: "key_12345678",
    ledgerIdempotencyKey: "growthpkg_charge_gpp_1",
    chargedAt: WED,
    createdAt: WED,
    updatedAt: WED,
    refundedAt: null,
    ...overrides,
  }
}

describe("purchaseView", () => {
  it("reports the post credits still available", () => {
    const view = purchaseView(purchase({ blogPostCreditsUsed: 2 }))
    expect(view.blogPostCreditsRemaining).toBe(3)
    expect(view.expertPostState).toBe("queued")
  })

  it("never reports a negative balance", () => {
    const view = purchaseView(purchase({ blogPostCreditsUsed: 9 }))
    expect(view.blogPostCreditsRemaining).toBe(0)
  })
})

const pkg = {
  id: "pkg_seo",
  kind: "seo_visibility",
  name: "SEO & Visibility",
  description: "A read, a plan and two posts.",
  creditsPrice: 2500,
  blogPostCredits: 2,
  expertPostIncluded: true,
  expertPostSlaDays: 2,
  active: true,
} as GrowthPackageDoc

const request = {
  businessId: "biz_1",
  projectId: "prj_1",
  userId: "usr_1",
  packageId: "pkg_seo",
  idempotencyKey: "idem_12345678",
}

const purchases = () => mongo.collection("growth_package_purchases")

beforeEach(() => {
  mongo.reset()
  consumeCredits.mockClear()
  consumeCredits.mockResolvedValue({ success: true, balance: 0 })
  notifyPackagePurchase.mockClear()
  subscribeNewsletter.mockClear()
  subscribeNewsletter.mockResolvedValue({ alreadySubscribed: false })
  usersFindOne.mockReset()
  usersFindOne.mockResolvedValue({ email: "founder@acme.com" })
  getGrowthPackage.mockReset()
  getGrowthPackage.mockResolvedValue(pkg)
})

describe("purchaseGrowthPackage", () => {
  it("writes the entitlement first and charges exactly the package price", async () => {
    const purchase = await purchaseGrowthPackage(request)

    expect(purchase.status).toBe("paid")
    expect(purchase.blogPostCreditsRemaining).toBe(2)
    expect(purchase.expertPostState).toBe("queued")
    expect(purchase.ledgerIdempotencyKey).toBe(`growthpkg_charge_${purchase.id}`)
    expect(consumeCredits).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: "usr_1",
        amount: 2500,
        transactionType: "growth_package_purchase",
        idempotencyKey: purchase.ledgerIdempotencyKey,
        referenceId: purchase.id,
        projectId: "prj_1",
      }),
    )
    expect(await purchases().countDocuments()).toBe(1)
    expect(notifyPackagePurchase).toHaveBeenCalledTimes(1)
  })

  it("subscribes the buyer to the blog newsletter when the package buys blog posts", async () => {
    await purchaseGrowthPackage(request)

    expect(subscribeNewsletter).toHaveBeenCalledWith("founder@acme.com", "growth_package")
  })

  it("never fails a paid purchase because the newsletter list is unreachable", async () => {
    subscribeNewsletter.mockRejectedValue(new Error("list down"))

    await expect(purchaseGrowthPackage(request)).resolves.toMatchObject({ status: "paid" })
  })

  it("does not subscribe anyone when the charge is refused", async () => {
    consumeCredits.mockResolvedValue({ success: false, balance: 0 })

    await expect(purchaseGrowthPackage(request)).rejects.toBeInstanceOf(AppError)
    expect(subscribeNewsletter).not.toHaveBeenCalled()
  })

  it("deletes the row when the charge is refused, so a row on file means paid", async () => {
    consumeCredits.mockResolvedValue({ success: false, balance: 0 })

    await expect(purchaseGrowthPackage(request)).rejects.toBeInstanceOf(AppError)
    expect(await purchases().countDocuments()).toBe(0)
    expect(notifyPackagePurchase).not.toHaveBeenCalled()
  })

  it("returns the purchase that already exists for a repeated request key", async () => {
    const first = await purchaseGrowthPackage(request)
    const second = await purchaseGrowthPackage(request)

    expect(second.id).toBe(first.id)
    expect(await purchases().countDocuments()).toBe(1)
    expect(consumeCredits).toHaveBeenCalledTimes(1)
  })

  it("refuses a key that was already spent by another business", async () => {
    await purchaseGrowthPackage(request)

    await expect(purchaseGrowthPackage({ ...request, businessId: "biz_2" })).rejects.toMatchObject({ status: 409 })
    expect(consumeCredits).toHaveBeenCalledTimes(1)
  })

  it("refuses a package that is not on sale before charging anything", async () => {
    getGrowthPackage.mockResolvedValue({ ...pkg, active: false })

    await expect(purchaseGrowthPackage(request)).rejects.toMatchObject({ status: 404 })
    expect(consumeCredits).not.toHaveBeenCalled()
    expect(await purchases().countDocuments()).toBe(0)
  })

  it("refuses a request key too short to make a purchase idempotent", async () => {
    await expect(purchaseGrowthPackage({ ...request, idempotencyKey: "short" })).rejects.toMatchObject({
      status: 422,
    })
    expect(consumeCredits).not.toHaveBeenCalled()
  })
})
