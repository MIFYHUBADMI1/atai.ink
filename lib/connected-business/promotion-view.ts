import type { ProductComparison } from "@/lib/analytics/product/insights"
import type { AdCampaignRequestDoc } from "@/lib/types/ads"
import type { GrowthPackagePurchaseDoc } from "@/lib/types/growth-packages"
import {
  parseDurationDays,
  promotionDaysLeft,
  promotionDurationDays,
  promotionEndsAt,
  promotionIsActive,
  type PromotionImpactView,
  type PromotionView,
} from "@/lib/types/promotions"

/**
 * Pure mappers from a stored purchase to the promotion the founder sees.
 *
 * Kept out of the server-only read module so the onboarding card, the package
 * stores and the analytics view all agree on one definition of "active".
 */

export function growthPromotionView(
  purchase: GrowthPackagePurchaseDoc,
  now: number = Date.now(),
): PromotionView {
  const durationDays = promotionDurationDays(purchase.durationDays)
  const endsAt = purchase.promotionEndsAt ?? promotionEndsAt(purchase.chargedAt, durationDays)
  return {
    id: purchase.id,
    source: "growth_package",
    packageId: purchase.packageId,
    packageName: purchase.packageName,
    purchasedAt: purchase.chargedAt,
    durationDays,
    endsAt,
    active: promotionIsActive(endsAt, now),
    daysLeft: promotionDaysLeft(endsAt, now),
  }
}

export function adPromotionView(
  request: AdCampaignRequestDoc,
  now: number = Date.now(),
): PromotionView | null {
  const purchasedAt = request.payment?.chargedAt
  const packageId = request.proposal?.packageId
  if (!purchasedAt || !packageId) return null

  const durationDays = promotionDurationDays(request.promotionDays ?? parseDurationDays(request.proposal?.duration))
  const endsAt = request.promotionEndsAt ?? promotionEndsAt(purchasedAt, durationDays)
  return {
    id: request.id,
    source: "ad_package",
    packageId,
    packageName: request.proposal?.title ?? request.preferences.objective,
    purchasedAt,
    durationDays,
    endsAt,
    active: promotionIsActive(endsAt, now),
    daysLeft: promotionDaysLeft(endsAt, now),
  }
}

export function toPromotionImpactView(
  promotion: PromotionView,
  comparison: ProductComparison,
  days: number,
): PromotionImpactView {
  return {
    source: promotion.source,
    packageId: promotion.packageId,
    packageName: promotion.packageName,
    purchasedAt: promotion.purchasedAt,
    endsAt: promotion.endsAt,
    active: promotion.active,
    days: Math.max(1, Math.floor(days)),
    comparison,
  }
}
