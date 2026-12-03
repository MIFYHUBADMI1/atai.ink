import "server-only"

/**
 * Buying a growth package with Atai Credits.
 *
 * One purchase row is the entitlement, and it is written before the charge so
 * the ledger key (`growthpkg_charge_<purchaseId>`) can never be reused by a
 * second purchase. The charge goes through the one ledger
 * (`lib/billing/credit-service.ts`); a failed charge deletes the row and tells
 * the founder, so a row on file always means "paid".
 */

import { ObjectId } from "mongodb"

import { consumeCredits, grantCredits } from "@/lib/billing/credit-service"
import { subscribeNewsletter } from "@/lib/blog/store"
import { usersCol } from "@/lib/db/collections"
import { ensureGrowthPackageIndexes, growthPackagePurchasesCol } from "@/lib/db/growth-package-collections"
import { AppError } from "@/lib/errors"
import { logger } from "@/lib/logging/logger"
import { cryptoId } from "@/lib/store/store"
import { GROWTH_PACKAGE_KIND_LABELS } from "@/lib/types/growth-packages"
import {
  formatPromotionDate,
  promotionDurationDays,
  promotionEndsAt,
} from "@/lib/types/promotions"
import type {
  ExpertPostState,
  GrowthPackageDoc,
  GrowthPackageKind,
  GrowthPackageOfferView,
  GrowthPackagePurchaseDoc,
  GrowthPackagePurchaseView,
} from "@/lib/types/growth-packages"
import { activeGrowthPackage, getGrowthPackage } from "./catalog"
import { notifyPackagePurchase } from "./notify"

const DAY_MS = 24 * 60 * 60 * 1000

/**
 * Add business days to a moment, skipping Saturday and Sunday.
 *
 * Holidays are not modelled — the SLA is tracked and shown, and the admin can
 * extend it from the purchase row. A weekend-start purchase still gets two full
 * working days, which is the honest reading of "within 2 business days".
 */
export function businessDaysFrom(startMs: number, days: number): number {
  if (days <= 0) return startMs
  let remaining = days
  let cursor = startMs
  while (remaining > 0) {
    cursor += DAY_MS
    const day = new Date(cursor).getUTCDay()
    if (day !== 0 && day !== 6) remaining -= 1
  }
  return cursor
}

/**
 * A package that is still running is not sold twice. The UI hides the button,
 * but the rule belongs here too: a second tab or a retried request must not
 * charge for a promotion that has not finished. The idempotency lookup runs
 * first, so an honest retry still returns its original purchase.
 */
async function assertPackageNotRunning(
  col: Awaited<ReturnType<typeof growthPackagePurchasesCol>>,
  businessId: string,
  packageId: string,
  now: number,
): Promise<void> {
  const rows = (await col
    .find({ businessId, packageId, status: "paid" })
    .sort({ chargedAt: -1 })
    .limit(20)
    .toArray()) as unknown as GrowthPackagePurchaseDoc[]
  const running = rows.find((row) => {
    const endsAt = row.promotionEndsAt ?? promotionEndsAt(row.chargedAt, row.durationDays)
    return endsAt > now
  })
  if (!running) return
  const endsAt = running.promotionEndsAt ?? promotionEndsAt(running.chargedAt, running.durationDays)
  throw new AppError(
    "PROMOTION_ACTIVE",
    `This package is still running until ${formatPromotionDate(endsAt)}. You can buy it again once it ends.`,
    409,
  )
}

export async function purchaseGrowthPackage(input: {
  businessId: string
  projectId: string
  userId: string
  packageId: string
  idempotencyKey: string
}): Promise<GrowthPackagePurchaseDoc> {
  await ensureGrowthPackageIndexes()

  const key = (input.idempotencyKey ?? "").trim().slice(0, 120)
  if (key.length < 8) throw new AppError("VALIDATION", "A purchase needs an idempotency key.", 422)

  const col = await growthPackagePurchasesCol()
  const existing = (await col.findOne({ idempotencyKey: key })) as GrowthPackagePurchaseDoc | null
  if (existing) {
    if (existing.businessId !== input.businessId) {
      throw new AppError("VALIDATION", "That purchase key belongs to another business.", 409)
    }
    // A key names one purchase. Reusing it for a different package must not
    // hand back the first package's entitlement as if it were the second.
    if (existing.packageId !== input.packageId) {
      throw new AppError("VALIDATION", "That purchase key belongs to another package.", 409)
    }
    return existing
  }

  const pkg = await getGrowthPackage(input.packageId)
  if (!pkg || !pkg.active) throw new AppError("NOT_FOUND", "That package is not available.", 404)

  const now = Date.now()
  await assertPackageNotRunning(col, input.businessId, pkg.id, now)

  const durationDays = promotionDurationDays(pkg.durationDays)
  const purchaseId = `gpp_${cryptoId()}`
  const doc: GrowthPackagePurchaseDoc = {
    _id: new ObjectId(),
    id: purchaseId,
    packageId: pkg.id,
    kind: pkg.kind,
    packageName: pkg.name,
    businessId: input.businessId,
    projectId: input.projectId,
    paidByUserId: input.userId,
    creditsPrice: pkg.creditsPrice,
    blogPostCredits: pkg.blogPostCredits,
    seoOptimisations: pkg.seoOptimisations ?? 0,
    visibilityLiftPercent: pkg.visibilityLiftPercent ?? 0,
    durationDays,
    promotionEndsAt: promotionEndsAt(now, durationDays),
    blogPostCreditsUsed: 0,
    blogPostCreditsRemaining: pkg.blogPostCredits,
    expertPostIncluded: pkg.expertPostIncluded,
    expertPostState: pkg.expertPostIncluded ? "queued" : "delivered",
    expertPostDueAt: pkg.expertPostIncluded ? businessDaysFrom(now, pkg.expertPostSlaDays) : null,
    expertPostDeliveredAt: null,
    status: "paid",
    idempotencyKey: key,
    ledgerIdempotencyKey: `growthpkg_charge_${purchaseId}`,
    chargedAt: now,
    createdAt: now,
    updatedAt: now,
    refundedAt: null,
  }

  try {
    await col.insertOne(doc as never)
  } catch (error) {
    // A concurrent request with the same key won the unique index. Return its
    // row instead of charging twice.
    const raced = (await col.findOne({ idempotencyKey: key })) as GrowthPackagePurchaseDoc | null
    if (raced) return raced
    throw error
  }

  const charge = await consumeCredits({
    userId: input.userId,
    amount: pkg.creditsPrice,
    transactionType: "growth_package_purchase",
    idempotencyKey: doc.ledgerIdempotencyKey,
    referenceType: "growth_package",
    referenceId: purchaseId,
    projectId: input.projectId,
    metadata: {
      kind: "growth_package_purchase",
      packageId: pkg.id,
      businessId: input.businessId,
      blogPostCredits: pkg.blogPostCredits,
    },
  })

  if (!charge.success) {
    await col.deleteOne({ id: purchaseId })
    throw new AppError("INSUFFICIENT_CREDITS")
  }

  await subscribeBuyerToNewsletter(doc)
  await notifyPackagePurchase(doc, { businessId: input.businessId })
  logger.info("growth.packages", "package purchased", {
    purchaseId,
    packageId: pkg.id,
    businessId: input.businessId,
    amount: pkg.creditsPrice,
  })
  return doc
}

/**
 * A blog package buys work that is announced on the Atai blog, so the buyer is
 * put on the newsletter at purchase time — asking them to find the subscribe
 * form afterwards is a step they would skip, and the posts they paid for would
 * go out to strangers. Best-effort: a failed subscribe never fails a paid
 * purchase, and a buyer who already receives it is left alone.
 */
async function subscribeBuyerToNewsletter(purchase: GrowthPackagePurchaseDoc): Promise<void> {
  if (purchase.kind !== "seo_visibility") return
  try {
    const user = await (await usersCol()).findOne(
      { id: purchase.paidByUserId },
      { projection: { email: 1 } },
    )
    if (!user?.email) return
    await subscribeNewsletter(user.email, "growth_package")
  } catch (error) {
    logger.warn("growth.packages", "newsletter subscribe after purchase failed", {
      purchaseId: purchase.id,
      error: error instanceof Error ? error.message : String(error),
    })
  }
}

export async function listPurchasesForBusiness(businessId: string, opts: { limit?: number } = {}) {
  await ensureGrowthPackageIndexes()
  return (await (await growthPackagePurchasesCol())
    .find({ businessId, status: "paid" })
    .sort({ createdAt: -1 })
    .limit(opts.limit ?? 25)
    .toArray()) as unknown as GrowthPackagePurchaseDoc[]
}

/** The purchase a package-gated campaign may reference. Newest paid row wins. */
export async function currentPurchase(businessId: string, kind: GrowthPackageKind) {
  const purchases = await listPurchasesForBusiness(businessId)
  return purchases.find((purchase) => purchase.kind === kind) ?? null
}

/** What this business may still spend from its packages. */
export async function packageEntitlements(businessId: string) {
  const purchases = await listPurchasesForBusiness(businessId)
  const postCreditsTotal = purchases.reduce((sum, purchase) => sum + purchase.blogPostCredits, 0)
  const postCreditsUsed = purchases.reduce((sum, purchase) => sum + purchase.blogPostCreditsUsed, 0)
  const studioAccess = postCreditsTotal - postCreditsUsed > 0
  const expertPosts = purchases.filter((purchase) => purchase.expertPostIncluded)
  return {
    purchases,
    postCreditsTotal,
    postCreditsUsed,
    postCreditsRemaining: Math.max(0, postCreditsTotal - postCreditsUsed),
    studioAccess,
    expertPostPending: expertPosts.some(
      (purchase) => purchase.expertPostState === "queued" || purchase.expertPostState === "in_progress",
    ),
    latest: purchases[0] ?? null,
  }
}

/** Admin: the fulfilment queue (expert posts still owed). */
export async function listExpertPostQueue() {
  await ensureGrowthPackageIndexes()
  return (await (await growthPackagePurchasesCol())
    .find({ status: "paid", expertPostIncluded: true, expertPostState: { $in: ["queued", "in_progress"] } })
    .sort({ expertPostDueAt: 1 })
    .limit(200)
    .toArray()) as unknown as GrowthPackagePurchaseDoc[]
}

export async function setExpertPostState(input: {
  purchaseId: string
  state: ExpertPostState
  adminId: string
}): Promise<GrowthPackagePurchaseDoc> {
  await ensureGrowthPackageIndexes()
  const col = await growthPackagePurchasesCol()
  const now = Date.now()
  const patch: Record<string, unknown> = { expertPostState: input.state, updatedAt: now }
  if (input.state === "delivered") patch.expertPostDeliveredAt = now
  const updated = (await col.findOneAndUpdate(
    { id: input.purchaseId, status: "paid" },
    { $set: patch },
    { returnDocument: "after" },
  )) as GrowthPackagePurchaseDoc | null
  if (!updated) throw new AppError("NOT_FOUND", "That purchase was not found.", 404)
  logger.info("growth.packages", "expert post state changed", {
    purchaseId: input.purchaseId,
    state: input.state,
    adminId: input.adminId,
  })
  return updated
}

/**
 * Refund a purchase back to permanent credits.
 *
 * Same rule as the ad refund: subscription credits that were consumed come back
 * as permanent credits, because their period may be over and a plain
 * subscription grant would create credits that silently expire.
 */
export async function refundGrowthPackagePurchase(input: {
  purchaseId: string
  adminId: string
  reason: string
}): Promise<GrowthPackagePurchaseDoc> {
  await ensureGrowthPackageIndexes()
  const col = await growthPackagePurchasesCol()
  const purchase = (await col.findOne({ id: input.purchaseId })) as GrowthPackagePurchaseDoc | null
  if (!purchase) throw new AppError("NOT_FOUND", "That purchase was not found.", 404)
  if (purchase.status !== "paid") throw new AppError("VALIDATION", "That purchase is already refunded.", 422)

  const refundKey = `growthpkg_refund_${purchase.id}`
  const granted = await grantCredits({
    userId: purchase.paidByUserId,
    creditType: "permanent",
    amount: purchase.creditsPrice,
    transactionType: "growth_package_refund",
    idempotencyKey: refundKey,
    referenceType: "growth_package",
    referenceId: purchase.id,
    projectId: purchase.projectId,
    metadata: { kind: "growth_package_refund", packageId: purchase.packageId, adminId: input.adminId },
  })
  if (!granted.success) throw new AppError("UNKNOWN", "The refund could not be recorded.")

  const updated = (await col.findOneAndUpdate(
    { id: purchase.id, status: "paid" },
    {
      $set: {
        status: "refunded",
        refundedAt: Date.now(),
        refundedBy: input.adminId,
        refundReason: input.reason.trim().slice(0, 500),
        updatedAt: Date.now(),
      },
    },
    { returnDocument: "after" },
  )) as GrowthPackagePurchaseDoc | null
  if (!updated) throw new AppError("VALIDATION", "That purchase changed while you were refunding it.", 409)
  return updated
}

export function packageView(pkg: GrowthPackageDoc): GrowthPackageOfferView {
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
    durationDays: promotionDurationDays(pkg.durationDays),
    expertPostIncluded: pkg.expertPostIncluded,
    expertPostSlaDays: pkg.expertPostSlaDays,
    active: pkg.active,
  }
}

export function purchaseView(purchase: GrowthPackagePurchaseDoc): GrowthPackagePurchaseView {
  return {
    id: purchase.id,
    packageId: purchase.packageId,
    kind: purchase.kind,
    packageName: purchase.packageName,
    creditsPrice: purchase.creditsPrice,
    blogPostCredits: purchase.blogPostCredits,
    seoOptimisations: purchase.seoOptimisations ?? 0,
    visibilityLiftPercent: purchase.visibilityLiftPercent ?? 0,
    durationDays: promotionDurationDays(purchase.durationDays),
    promotionEndsAt:
      purchase.promotionEndsAt ?? promotionEndsAt(purchase.chargedAt, purchase.durationDays),
    blogPostCreditsUsed: purchase.blogPostCreditsUsed,
    // Legacy rows predate the stored counter; the arithmetic is the same.
    blogPostCreditsRemaining:
      purchase.blogPostCreditsRemaining ?? Math.max(0, purchase.blogPostCredits - purchase.blogPostCreditsUsed),
    expertPostIncluded: purchase.expertPostIncluded,
    expertPostState: purchase.expertPostState,
    expertPostDueAt: purchase.expertPostDueAt,
    expertPostDeliveredAt: purchase.expertPostDeliveredAt,
    status: purchase.status,
    chargedAt: purchase.chargedAt,
    refundedAt: purchase.refundedAt,
  }
}

export { activeGrowthPackage }
