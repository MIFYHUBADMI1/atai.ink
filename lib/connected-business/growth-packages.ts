import "server-only"

/**
 * Growth packages, addressed by business.
 *
 * The catalogue and the entitlement service are project-scoped (credits,
 * reference ids) and know nothing about memberships. This module is the one
 * bridge: it authorises the member, resolves the anchor project, and keeps the
 * anchor id out of the browser. The **acting member pays** — credits are
 * personal — while the purchase belongs to the business, so every member with
 * `growth.read` sees what was bought.
 */

import type { Actor } from "@/lib/business/permissions"
import { resolveBusinessAnchorProject } from "@/lib/connected-business/anchor"
import { activeGrowthPackage, listGrowthPackages } from "@/lib/growth-packages/catalog"
import {
  packageEntitlements,
  packageView,
  purchaseGrowthPackage,
  purchaseView,
} from "@/lib/growth-packages/purchases"
import type {
  GrowthPackageKind,
  GrowthPackageOfferView,
  GrowthPackageOverviewView,
} from "@/lib/types/growth-packages"
import { GROWTH_PACKAGE_KIND_LABELS } from "@/lib/types/growth-packages"

function offerView(pkg: {
  id: string
  kind: GrowthPackageKind
  name: string
  description: string
  creditsPrice: number
  blogPostCredits: number
  seoOptimisations?: number
  visibilityLiftPercent?: number
  expertPostIncluded: boolean
  expertPostSlaDays: number
}): GrowthPackageOfferView {
  return {
    id: pkg.id,
    kind: pkg.kind,
    kindLabel: GROWTH_PACKAGE_KIND_LABELS[pkg.kind],
    name: pkg.name,
    description: pkg.description,
    creditsPrice: pkg.creditsPrice,
    blogPostCredits: pkg.blogPostCredits,
    seoOptimisations: pkg.seoOptimisations ?? 0,
    visibilityLiftPercent: pkg.visibilityLiftPercent ?? 0,
    expertPostIncluded: pkg.expertPostIncluded,
    expertPostSlaDays: pkg.expertPostSlaDays,
    active: true,
  }
}

/** The catalogue and what this business already owns. Free to read. */
export async function growthPackageOverview(input: {
  businessId: string
  actor: Actor
}): Promise<GrowthPackageOverviewView> {
  await resolveBusinessAnchorProject({ businessId: input.businessId, actor: input.actor, permission: "growth.read" })

  const [packages, entitlements] = await Promise.all([
    listGrowthPackages(),
    packageEntitlements(input.businessId),
  ])

  return {
    packages: packages.map(offerView),
    purchases: entitlements.purchases.map(purchaseView),
    postCreditsTotal: entitlements.postCreditsTotal,
    postCreditsUsed: entitlements.postCreditsUsed,
    postCreditsRemaining: entitlements.postCreditsRemaining,
    studioAccess: entitlements.studioAccess,
    expertPostPending: entitlements.expertPostPending,
  }
}

export async function purchasePackageForBusiness(input: {
  businessId: string
  actor: Actor
  packageId: string
  idempotencyKey: string
}) {
  const { project } = await resolveBusinessAnchorProject({
    businessId: input.businessId,
    actor: input.actor,
    permission: "growth.publish",
  })

  const purchase = await purchaseGrowthPackage({
    businessId: input.businessId,
    projectId: project.id,
    userId: input.actor.id,
    packageId: input.packageId,
    idempotencyKey: input.idempotencyKey,
  })

  return purchaseView(purchase)
}

/**
 * Whether a package-gated campaign may be used. Read-only and free; the caller
 * decides what to say when the answer is "no".
 */
export async function packageReadyFor(businessId: string, kind: GrowthPackageKind) {
  const [pkg, entitlements] = await Promise.all([activeGrowthPackage(kind), packageEntitlements(businessId)])
  const purchase = entitlements.purchases.find((row) => row.kind === kind) ?? null
  return { available: pkg !== null, purchased: purchase !== null, purchase }
}
