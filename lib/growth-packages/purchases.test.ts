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
const DAY_MS = 24 * 60 * 60 * 1000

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

  it("reports the promotion window the purchase was sold with", () => {
    const view = purchaseView(purchase({ durationDays: 30, promotionEndsAt: WED + 30 * 24 * 60 * 60 * 1000 }))
    expect(view.durationDays).toBe(30)
    expect(view.promotionEndsAt).toBe(WED + 30 * 24 * 60 * 60 * 1000)
  })

  it("derives the window for a row written before promotionEndsAt existed", () => {
    const view = purchaseView(purchase({ chargedAt: WED, durationDays: 30, promotionEndsAt: undefined }))
    expect(view.promotionEndsAt).toBe(WED + 30 * 24 * 60 * 60 * 1000)
  })
})

const pkg = {
  id: "pkg_seo",
  kind: "seo_visibility",
  name: "SEO & Visibility",
  description: "A read, a plan and two posts.",
  creditsPrice: 2500,
  blogPostCredits: 2,
  durationDays: 30,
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

  it("refuses a key that already bought a different package", async () => {
    await purchaseGrowthPackage(request)

    await expect(
      purchaseGrowthPackage({ ...request, packageId: "pkg_other" }),
    ).rejects.toMatchObject({ status: 409 })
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

  it("writes the promotion window at charge time", async () => {
    const purchase = await purchaseGrowthPackage(request)

    expect(purchase.durationDays).toBe(30)
    expect(purchase.promotionEndsAt).toBe(purchase.chargedAt + 30 * DAY_MS)
  })

  it("refuses a second purchase while the first promotion is still running", async () => {
    await purchaseGrowthPackage(request)

    await expect(
      purchaseGrowthPackage({ ...request, idempotencyKey: "idem_second_1234" }),
    ).rejects.toMatchObject({ status: 409, code: "PROMOTION_ACTIVE" })
    expect(consumeCredits).toHaveBeenCalledTimes(1)
    expect(await purchases().countDocuments()).toBe(1)
  })

  it("allows a new purchase once the stored window has ended", async () => {
    const old = Date.now() - 40 * DAY_MS
    await purchases().insertOne(
      purchase({
        id: "gpp_old",
        packageId: "pkg_seo",
        idempotencyKey: "old_key_1234",
        chargedAt: old,
        createdAt: old,
        updatedAt: old,
        durationDays: 30,
        promotionEndsAt: old + 30 * DAY_MS,
      }) as never,
    )

    const next = await purchaseGrowthPackage({ ...request, idempotencyKey: "idem_after_1234" })

    expect(next.id).not.toBe("gpp_old")
    expect(consumeCredits).toHaveBeenCalledTimes(1)
  })

  it("judges a legacy row with no stored window by its chargedAt and duration", async () => {
    const recent = Date.now() - 5 * DAY_MS
    await purchases().insertOne(
      purchase({
        id: "gpp_legacy",
        packageId: "pkg_seo",
        idempotencyKey: "legacy_key_1234",
        chargedAt: recent,
        createdAt: recent,
        updatedAt: recent,
        durationDays: 30,
        promotionEndsAt: undefined,
      }) as never,
    )

    await expect(
      purchaseGrowthPackage({ ...request, idempotencyKey: "idem_legacy_1234" }),
    ).rejects.toMatchObject({ status: 409, code: "PROMOTION_ACTIVE" })
  })
})
