import "server-only"

import { requireBusinessAccess } from "@/lib/business/access"
import type { Actor } from "@/lib/business/permissions"
import { listPurchasesForBusiness } from "@/lib/growth-packages/purchases"
import { listPaidAdPackageRequestsForBusiness } from "@/lib/marketing/ads/requests"
import type { PromotionOverviewView, PromotionView } from "@/lib/types/promotions"
import { adPromotionView, growthPromotionView } from "./promotion-view"

/**
 * The promotions a connected business owns.
 *
 * A growth package and an advertising package are stored in different
 * collections, but they are the same product idea: a paid window during which
 * the business is being promoted. This module is the one read that joins them,
 * so the onboarding step, the package stores and the analytics baseline all
 * agree on what is running and when it ends.
 */

export async function promotionOverview(input: {
  businessId: string
  actor: Actor
  now?: number
}): Promise<PromotionOverviewView> {
  await requireBusinessAccess({
    businessId: input.businessId,
    actor: input.actor,
    permission: "growth.read",
  })
  return promotionOverviewForBusiness(input.businessId, input.now)
}

/**
 * Internal read for callers that have already authorised the business (the
 * analytics route and page do, through their own gate). A database failure is
 * allowed to surface; silently treating it as "no promotion" would hide a
 * running campaign and could allow a second charge.
 */
export async function promotionOverviewForBusiness(
  businessId: string,
  now: number = Date.now(),
): Promise<PromotionOverviewView> {
  const [growthPurchases, adRequests] = await Promise.all([
    listPurchasesForBusiness(businessId),
    listPaidAdPackageRequestsForBusiness(businessId),
  ])

  const all = [
    ...growthPurchases.map((purchase) => growthPromotionView(purchase, now)),
    ...adRequests
      .map((request) => adPromotionView(request, now))
      .filter((promotion): promotion is PromotionView => promotion !== null),
  ].sort((a, b) => b.purchasedAt - a.purchasedAt)

  const first = all.reduce<PromotionView | null>(
    (earliest, promotion) => (!earliest || promotion.purchasedAt < earliest.purchasedAt ? promotion : earliest),
    null,
  )

  return {
    active: all.filter((promotion) => promotion.active),
    all,
    first,
  }
}

/**
 * The active promotion for one package, if any. Used by the purchase paths to
 * refuse a second charge while the first window is still running.
 */
export async function runningPromotionForPackage(
  businessId: string,
  packageId: string,
  now: number = Date.now(),
): Promise<PromotionView | null> {
  const overview = await promotionOverviewForBusiness(businessId, now)
  return overview.active.find((promotion) => promotion.packageId === packageId) ?? null
}
