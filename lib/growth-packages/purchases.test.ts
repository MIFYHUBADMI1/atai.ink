import { describe, expect, it } from "vitest"

import { businessDaysFrom, purchaseView } from "./purchases"
import type { GrowthPackagePurchaseDoc } from "@/lib/types/growth-packages"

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
