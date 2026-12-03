import type { ObjectId } from "mongodb"

import type { CampaignKind } from "./db"
import type { PromotionView } from "./promotions"

/**
 * Growth packages — the admin-priced bundles a business buys with Atai Credits.
 *
 * Same shape of control as the promotional ad packages (`ad_pricing_packages`):
 * the catalogue lives in Mongo, the admin edits every number, and the UI never
 * carries a price of its own. A purchase is the entitlement; a campaign only
 * points at one.
 */

export const GROWTH_PACKAGE_KINDS = ["seo_visibility"] as const
export type GrowthPackageKind = (typeof GROWTH_PACKAGE_KINDS)[number]

export const GROWTH_PACKAGE_KIND_LABELS: Record<GrowthPackageKind, string> = {
  seo_visibility: "SEO, visibility & rank",
}

/**
 * The one place the campaign vocabulary and the package vocabulary meet. A
 * campaign kind that is not `manual` names the package it requires; a kind with
 * no entry cannot be planned at all.
 */
export const PACKAGE_KIND_FOR_CAMPAIGN: Partial<Record<CampaignKind, GrowthPackageKind>> = {
  seo_package: "seo_visibility",
}

export interface GrowthPackageDoc {
  _id: ObjectId
  id: string
  kind: GrowthPackageKind
  name: string
  description: string
  /** Price in Atai Credits. Never a card charge. */
  creditsPrice: number
  /** Blog posts the buyer may write and submit for review. */
  blogPostCredits: number
  /** Search-engine optimisation passes the package includes. */
  seoOptimisations: number
  /** The visibility lift the package is sold for, as a percentage. */
  visibilityLiftPercent: number
  /** How long the promotion runs from the moment it is paid for. */
  durationDays: number
  /** Whether one expert-written post is part of the package. */
  expertPostIncluded: boolean
  /** Business days after purchase the expert post is due. Operational SLA. */
  expertPostSlaDays: number
  active: boolean
  createdAt: number
  updatedAt: number
}

/** What the browser is told about a package. Client-safe: no `_id`, no internals. */
export interface GrowthPackageOfferView {
  id: string
  kind: GrowthPackageKind
  kindLabel: string
  name: string
  description: string
  creditsPrice: number
  blogPostCredits: number
  seoOptimisations: number
  visibilityLiftPercent: number
  durationDays: number
  expertPostIncluded: boolean
  expertPostSlaDays: number
  active: boolean
}

export interface GrowthPackagePurchaseView {
  id: string
  packageId: string
  kind: GrowthPackageKind
  packageName: string
  creditsPrice: number
  blogPostCredits: number
  seoOptimisations: number
  visibilityLiftPercent: number
  /** The promotion window the purchase bought, snapshot at charge. */
  durationDays: number
  promotionEndsAt: number | null
  blogPostCreditsUsed: number
  blogPostCreditsRemaining: number
  expertPostIncluded: boolean
  expertPostState: ExpertPostState
  expertPostDueAt: number | null
  expertPostDeliveredAt: number | null
  status: "paid" | "refunded"
  chargedAt: number
  refundedAt: number | null
}

export interface GrowthPackageOverviewView {
  packages: GrowthPackageOfferView[]
  purchases: GrowthPackagePurchaseView[]
  /** The paid promotion windows, so the store can count down and lock a rerun. */
  promotions: PromotionView[]
  postCreditsTotal: number
  postCreditsUsed: number
  postCreditsRemaining: number
  studioAccess: boolean
  expertPostPending: boolean
}

export const EXPERT_POST_STATES = ["queued", "in_progress", "delivered", "cancelled"] as const
export type ExpertPostState = (typeof EXPERT_POST_STATES)[number]

/**
 * One purchase. The row is the entitlement: post credits, the expert-post
 * obligation and the SLA clock all read from here, not from the package (whose
 * price and inclusions may change later).
 */
export interface GrowthPackagePurchaseDoc {
  _id: ObjectId
  id: string
  /** The package as it was sold — a snapshot, so a later edit cannot rewrite
   *  what the founder paid for. */
  packageId: string
  kind: GrowthPackageKind
  packageName: string
  businessId: string
  projectId: string
  /** The account that paid. Credits are personal, so this is the payer. */
  paidByUserId: string
  creditsPrice: number
  blogPostCredits: number
  /** Snapshots of what the package promised, so a later edit cannot rewrite it. */
  seoOptimisations: number
  visibilityLiftPercent: number
  /** How long the promotion runs. Optional on rows written before it existed. */
  durationDays?: number
  /** Epoch ms the promotion ends. Optional on rows written before it existed. */
  promotionEndsAt?: number | null
  blogPostCreditsUsed: number
  /** Kept in lockstep with `used` so a spend is one guarded, atomic update. */
  blogPostCreditsRemaining: number
  expertPostIncluded: boolean
  expertPostState: ExpertPostState
  /** Epoch ms the expert post is due. Absent when the package excludes it. */
  expertPostDueAt: number | null
  expertPostDeliveredAt: number | null
  status: "paid" | "refunded"
  /** Client-supplied, so a double click or a retry charges once. */
  idempotencyKey: string
  ledgerIdempotencyKey: string
  chargedAt: number
  createdAt: number
  updatedAt: number
  refundedAt: number | null
  refundedBy?: string | null
  refundReason?: string | null
}
