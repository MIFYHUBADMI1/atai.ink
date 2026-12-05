import "server-only"

import { requireBusinessAccess } from "@/lib/business/access"
import { userActor, type Actor } from "@/lib/business/permissions"
import { resolveBusinessAnchorProject } from "@/lib/connected-business/anchor"
import { authorizeAds, entitlementDenial } from "@/lib/billing/entitlements/require"
import { auditableSiteUrl } from "@/lib/connected-business/site-url"
import { adCampaignRequestsCol } from "@/lib/db/ads-collections"
import { AppError } from "@/lib/errors"
import { acceptProposal, issueProposal, transitionAdRequest } from "@/lib/marketing/ads/lifecycle"
import { chargeAdRequest } from "@/lib/marketing/ads/billing"
import {
  createAdRequest,
  getAdRequestByIdempotencyKey,
  listPaidAdPackageRequestsForBusiness,
} from "@/lib/marketing/ads/requests"
import { getPricingPackage, listPricingPackages } from "@/lib/marketing/ads/pricing"
import { formatPromotionDate, promotionEndsAt, type PromotionView } from "@/lib/types/promotions"
import type { AdCampaignRequestDoc, AdPricingPackageDoc, AdRequestSubmission } from "@/lib/types/ads"
import type { ProposalDraftInput } from "@/lib/marketing/ads/lifecycle-rules"
import type { MirrorProject } from "@/lib/types/project"
import { adPromotionView } from "./promotion-view"
import { runningPromotionForPackage } from "./promotions"

/**
 * Advertising packages, sold from inside a connected business.
 *
 * The ads engine already exists and stays the one engine: a package purchase
 * creates a normal ad request, issues the quotation at the package price, the
 * founder accepts it by buying, and `chargeAdRequest` moves the credits. The
 * admin executes it from `/admin/ads` exactly as before.
 *
 * Two rules are specific to this bridge:
 *  - the acting member must own the anchor project, because an ad request is
 *    owned by a user and a member must never spend another account's credits;
 *  - the target is the address Atai proved (`auditableSiteUrl`), never a typed
 *    URL — a paid campaign must point at a site we know is theirs.
 */

export interface AdPackageOfferView {
  id: string
  name: string
  description: string
  durationDays: number
  creditsPrice: number
  estimatedImpressionsMin: number
  estimatedImpressionsMax: number
  channels: string[]
}

/** The system id stamped on a quotation the package issued, not a person. */
export const PACKAGE_ISSUER_ID = "atai-package"

/**
 * The first seed described every package with "not guaranteed" language. That
 * belongs in the Terms, not on the sales card, so a row still carrying the
 * original text is shown with the human-crafted framing. An admin-edited
 * description never matches and is shown as written.
 */
const LEGACY_PACKAGE_DESCRIPTIONS: Record<string, string> = {
  "A short, focused promotional burst. Impression ranges are estimates, not guarantees.":
    "A short, focused burst, crafted by Atai's team — written and placed by a person, not a template.",
  "A one-week campaign with a wider audience. Estimates only — not guaranteed delivery.":
    "A one-week campaign with a wider audience, crafted and run by Atai's team.",
  "A two-week campaign. Visibility ranges are planning estimates, not customers or sales.":
    "A two-week campaign that puts real people behind your message, from concept to placement.",
  "A month-long campaign. Atai's team executes manually; ranges are not guaranteed.":
    "A month-long campaign, crafted end to end by Atai's team — the opposite of automated noise.",
}

function customerFacingDescription(description: string): string {
  return LEGACY_PACKAGE_DESCRIPTIONS[description] ?? description
}

function offerView(pkg: AdPricingPackageDoc): AdPackageOfferView {
  return {
    id: pkg.id,
    name: pkg.name,
    description: customerFacingDescription(pkg.description),
    durationDays: pkg.durationDays,
    creditsPrice: pkg.creditsPrice,
    estimatedImpressionsMin: pkg.estimatedImpressionsMin,
    estimatedImpressionsMax: pkg.estimatedImpressionsMax,
    channels: pkg.channels,
  }
}

export async function listAdPackageOffers(input: {
  businessId: string
  actor: Actor
}): Promise<AdPackageOfferView[]> {
  await requireBusinessAccess({ businessId: input.businessId, actor: input.actor, permission: "growth.read" })
  const packages = await listPricingPackages()
  return packages.map(offerView)
}

/** The advertising promotions this business has paid for, newest first. */
export async function listAdPackagePromotions(input: {
  businessId: string
  actor: Actor
  now?: number
}): Promise<PromotionView[]> {
  await requireBusinessAccess({ businessId: input.businessId, actor: input.actor, permission: "growth.read" })
  const requests = await listPaidAdPackageRequestsForBusiness(input.businessId)
  const now = input.now ?? Date.now()
  return requests
    .map((request) => adPromotionView(request, now))
    .filter((promotion): promotion is PromotionView => promotion !== null)
}

function assessmentLine(project: MirrorProject): string {
  const result = project.intake?.assessment?.result
  return result?.understanding?.slice(0, 1200) ?? ""
}

function audienceLine(project: MirrorProject): string {
  const result = project.intake?.assessment?.result
  if (!result) return ""
  const priorities = result.priorities.slice(0, 3).map((priority) => priority.title)
  return [project.intake?.targetCustomers, ...priorities].filter(Boolean).join("; ").slice(0, 600)
}

/**
 * The submission a package purchase sends.
 *
 * Pure, because every field here is a promise to the founder: the target is
 * the address we proved, the budget is the price they were shown, and the six
 * acknowledgements are the ones the purchase dialog collected.
 */
export function buildPackageSubmission(input: {
  businessName: string
  siteUrl: string
  project: MirrorProject
  pkg: AdPricingPackageDoc
  pitch: string
}): AdRequestSubmission {
  const pitch = input.pitch.trim().slice(0, 1000)
  return {
    business: {
      name: input.businessName,
      liveUrl: input.siteUrl,
      description: assessmentLine(input.project),
      industry: "",
      targetAudience: audienceLine(input.project),
      mainProduct: "",
      location: "",
      contact: "",
      socialLinks: [],
      pricingInfo: "",
      stage: "",
    },
    promote: {
      goals: ["awareness"],
      pitch,
      context: customerFacingDescription(input.pkg.description),
    },
    audience: {
      who: audienceLine(input.project),
      ageRange: "",
      countries: "",
      regions: "",
      interests: "",
      customerType: "",
      problems: "",
      profile: "",
    },
    preferences: {
      objective: input.pkg.name,
      channels: input.pkg.channels,
      duration: `${input.pkg.durationDays} days`,
      startDate: "",
      frequency: "",
      contentFormat: "",
      brandVoice: "",
      callToAction: "",
      budgetNote: `${input.pkg.creditsPrice} Atai Credits`,
      instructions: "",
    },
    assets: [],
    creation: { mode: "atai_recommends", vision: "" },
    confirmations: {
      urlCorrect: true,
      infoAccurate: true,
      assetsAuthorized: true,
      manualExecutionUnderstood: true,
      noGuarantees: true,
      noAutoApproval: true,
    },
  }
}

/** The quotation the package issues: the price and reach the founder saw. */
export function packageProposalDraft(input: { project: MirrorProject; pkg: AdPricingPackageDoc }): ProposalDraftInput {
  return {
    title: input.pkg.name,
    description: customerFacingDescription(input.pkg.description),
    objectives: ["awareness"],
    audience: audienceLine(input.project),
    platforms: input.pkg.channels,
    formats: [],
    creativeScope: "Atai's team prepares the creative from your business information.",
    duration: `${input.pkg.durationDays} days`,
    frequency: "",
    deliverables: [],
    estimatedImpressionsMin: input.pkg.estimatedImpressionsMin,
    estimatedImpressionsMax: input.pkg.estimatedImpressionsMax,
    estimateNote: "Estimated impressions are planning ranges based on the selected package and audience.",
    creditsPrice: input.pkg.creditsPrice,
    breakdown: [{ label: input.pkg.name, credits: input.pkg.creditsPrice }],
    conditions: "Crafted and run by Atai's team. Nothing is published automatically.",
    packageId: input.pkg.id,
  }
}

export async function purchaseAdPackage(input: {
  businessId: string
  userId: string
  packageId: string
  pitch: string
  idempotencyKey: string
}): Promise<{ request: AdCampaignRequestDoc; package: AdPackageOfferView }> {
  const actor = userActor(input.userId)
  const access = await requireBusinessAccess({
    businessId: input.businessId,
    actor,
    permission: "growth.publish",
  })
  const { project, ownerId } = await resolveBusinessAnchorProject({
    businessId: input.businessId,
    actor,
    permission: "growth.publish",
  })

  // Credits are personal. A member who is not the anchor owner would be paying
  // from their own balance for a record owned by someone else.
  if (ownerId !== input.userId) {
    throw new AppError(
      "BUSINESS_FORBIDDEN",
      "Only the business owner can buy an advertising package. Ask the owner to buy it, or manage members from Settings.",
    )
  }

  // Advertising is a Growth+ feature. Credits remain a separate check below.
  const denied = entitlementDenial(await authorizeAds(ownerId))
  if (denied) throw new AppError("PLAN_LIMIT", denied.message, 402)

  const pkg = await getPricingPackage(input.packageId)
  if (!pkg || !pkg.active) throw new AppError("NOT_FOUND", "That package is not available.", 404)

  // A retry of the same request must be allowed through to the existing
  // request, even while the promotion it bought is running. A new purchase of
  // a package that has not finished is refused instead of charged twice.
  const key = input.idempotencyKey.trim().slice(0, 120)
  const existing = key.length >= 8 ? await getAdRequestByIdempotencyKey(key) : null
  // A key names one purchase. A key from another account, business or package
  // must be refused, not allowed to replay that request through this purchase.
  if (existing) {
    const samePurchase =
      existing.userId === input.userId &&
      existing.businessId === input.businessId &&
      // A request that has not been quoted yet is still this key's own retry;
      // once quoted, the package it names must be the one being bought.
      (!existing.proposal || existing.proposal.packageId === pkg.id)
    if (!samePurchase) {
      throw new AppError("VALIDATION", "That request key belongs to another purchase.", 409)
    }
  }
  const isRetry = Boolean(existing)
  if (!isRetry) {
    const running = await runningPromotionForPackage(input.businessId, pkg.id)
    if (running) {
      throw new AppError(
        "PROMOTION_ACTIVE",
        `This campaign is still running until ${formatPromotionDate(running.endsAt)}. You can buy it again once it ends.`,
        409,
      )
    }
  }

  const site = await auditableSiteUrl(project, input.businessId)
  if (!site) {
    throw new AppError("VALIDATION", "Prove your domain first — a paid campaign must point at a site you own.", 422)
  }

  const pitch = input.pitch.trim().slice(0, 1000)
  if (pitch.length < 20) {
    throw new AppError("VALIDATION", "Tell us in one sentence what people should know about the business.", 422)
  }

  let request = await createAdRequest({
    userId: input.userId,
    projectId: project.id,
    idempotencyKey: input.idempotencyKey,
    surface: "business",
    businessId: input.businessId,
    submission: buildPackageSubmission({
      businessName: access.business.name,
      siteUrl: site.url,
      project,
      pkg,
      pitch,
    }),
  })

  // The package *is* the quotation, so no human review happens before it. A
  // fresh request is `submitted`, which cannot quote directly, so move it into
  // review first. Each step is skipped on a retry so a lost response cannot
  // re-issue a quotation or move a paid request backwards.
  if (request.status === "submitted") {
    request = await transitionAdRequest({
      requestId: request.id,
      to: "under_review",
      actor: "system",
      actorUserId: PACKAGE_ISSUER_ID,
      detail: "Package purchase received. Preparing the quotation.",
      visibility: "internal",
      notify: false,
    })
  }
  if (!request.proposal) {
    request = await issueProposal({
      requestId: request.id,
      adminId: PACKAGE_ISSUER_ID,
      draft: packageProposalDraft({ project, pkg }),
    })
  }
  if (request.status === "awaiting_approval") {
    request = await acceptProposal({ requestId: request.id, userId: input.userId })
  }
  const paid = await chargeAdRequest({
    requestId: request.id,
    userId: input.userId,
    idempotencyKey: `${input.idempotencyKey}-pay`,
  })

  // Snapshot the promotion window at charge time. A later admin edit to the
  // package's duration must not rewrite what this founder already bought.
  const endsAt = paid.payment?.chargedAt
    ? promotionEndsAt(paid.payment.chargedAt, pkg.durationDays)
    : null
  if (endsAt !== null) {
    await (await adCampaignRequestsCol()).updateOne(
      { id: paid.id },
      { $set: { promotionDays: pkg.durationDays, promotionEndsAt: endsAt, updatedAt: Date.now() } },
    )
    paid.promotionDays = pkg.durationDays
    paid.promotionEndsAt = endsAt
  }

  return { request: paid, package: offerView(pkg) }
}

/** The founder's view of a package purchase, without internal proposal noise. */
export function adPackageRequestView(request: AdCampaignRequestDoc) {
  return {
    id: request.id,
    status: request.status,
    title: request.proposal?.title ?? request.preferences.objective,
    creditsPrice: request.proposal?.creditsPrice ?? 0,
    duration: request.proposal?.duration ?? "",
    estimatedImpressionsMin: request.proposal?.estimatedImpressionsMin ?? null,
    estimatedImpressionsMax: request.proposal?.estimatedImpressionsMax ?? null,
    promotionEndsAt: request.promotionEndsAt ?? null,
    paid: request.payment?.status === "paid",
    createdAt: request.createdAt,
  }
}

export type AdPackagePurchaseView = ReturnType<typeof adPackageRequestView>
