import { describe, expect, it } from "vitest"

import type { ProductComparison } from "@/lib/analytics/product/insights"
import type { AdCampaignRequestDoc } from "@/lib/types/ads"
import type { GrowthPackagePurchaseDoc } from "@/lib/types/growth-packages"
import { PROMOTION_DAY_MS } from "@/lib/types/promotions"
import { adPromotionView, growthPromotionView, toPromotionImpactView } from "./promotion-view"

const DAY = PROMOTION_DAY_MS
const now = Date.UTC(2026, 1, 1, 12, 0, 0)

function growthPurchase(overrides: Partial<GrowthPackagePurchaseDoc> = {}): GrowthPackagePurchaseDoc {
  return {
    id: "gpp_1",
    packageId: "pkg_seo",
    packageName: "SEO & Visibility",
    chargedAt: now - 5 * DAY,
    durationDays: 30,
    status: "paid",
    ...overrides,
  } as GrowthPackagePurchaseDoc
}

function adRequest(overrides: Partial<AdCampaignRequestDoc> = {}): AdCampaignRequestDoc {
  return {
    id: "adr_1",
    proposal: { title: "Reach package", packageId: "pkg_reach", duration: "14 days" },
    payment: { status: "paid", chargedAt: now - 2 * DAY },
    preferences: { objective: "Reach new customers" },
    ...overrides,
  } as AdCampaignRequestDoc
}

describe("growthPromotionView", () => {
  it("reads the stored window and says how long is left", () => {
    const view = growthPromotionView(growthPurchase(), now)
    expect(view.source).toBe("growth_package")
    expect(view.active).toBe(true)
    expect(view.durationDays).toBe(30)
    expect(view.endsAt).toBe(now + 25 * DAY)
    expect(view.daysLeft).toBe(25)
  })

  it("derives the window for a purchase written before the snapshot existed", () => {
    const view = growthPromotionView(growthPurchase({ promotionEndsAt: undefined }), now)
    expect(view.endsAt).toBe(now + 25 * DAY)
  })

  it("marks a finished window inactive", () => {
    const view = growthPromotionView(
      growthPurchase({ chargedAt: now - 40 * DAY, promotionEndsAt: now - 10 * DAY }),
      now,
    )
    expect(view.active).toBe(false)
    expect(view.daysLeft).toBe(0)
  })
})

describe("adPromotionView", () => {
  it("uses the snapshot written at charge time", () => {
    const view = adPromotionView(adRequest({ promotionDays: 14, promotionEndsAt: now + 12 * DAY }), now)
    expect(view).not.toBeNull()
    expect(view?.source).toBe("ad_package")
    expect(view?.active).toBe(true)
    expect(view?.daysLeft).toBe(12)
  })

  it("reads the duration from the proposal when the snapshot is missing", () => {
    const view = adPromotionView(adRequest(), now)
    expect(view?.durationDays).toBe(14)
    expect(view?.endsAt).toBe(now + 12 * DAY)
  })

  it("ignores a request that was never paid", () => {
    expect(adPromotionView(adRequest({ payment: { status: "pending" } }), now)).toBeNull()
  })

  it("ignores a request that is not a package purchase", () => {
    expect(adPromotionView(adRequest({ proposal: { title: "Custom", duration: "14 days" } }), now)).toBeNull()
  })
})

describe("toPromotionImpactView", () => {
  it("carries the promotion facts and the baseline window length", () => {
    const promotion = growthPromotionView(growthPurchase(), now)
    const comparison = {} as ProductComparison
    const impact = toPromotionImpactView(promotion, comparison, 30)
    expect(impact.packageName).toBe("SEO & Visibility")
    expect(impact.purchasedAt).toBe(promotion.purchasedAt)
    expect(impact.active).toBe(true)
    expect(impact.days).toBe(30)
    expect(impact.comparison).toBe(comparison)
  })
})
