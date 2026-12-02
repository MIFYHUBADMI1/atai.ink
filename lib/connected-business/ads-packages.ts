import "server-only"

import { requireBusinessAccess } from "@/lib/business/access"
import { userActor, type Actor } from "@/lib/business/permissions"
import { resolveBusinessAnchorProject } from "@/lib/connected-business/anchor"
import { auditableSiteUrl } from "@/lib/connected-business/site-url"
import { AppError } from "@/lib/errors"
import { acceptProposal, issueProposal } from "@/lib/marketing/ads/lifecycle"
import { chargeAdRequest } from "@/lib/marketing/ads/billing"
import { createAdRequest } from "@/lib/marketing/ads/requests"
import { getPricingPackage, listPricingPackages } from "@/lib/marketing/ads/pricing"
import type { AdCampaignRequestDoc, AdPricingPackageDoc, AdRequestSubmission } from "@/lib/types/ads"
import type { ProposalDraftInput } from "@/lib/marketing/ads/lifecycle-rules"
import type { MirrorProject } from "@/lib/types/project"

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

function offerView(pkg: AdPricingPackageDoc): AdPackageOfferView {
  return {
    id: pkg.id,
    name: pkg.name,
    description: pkg.description,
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
      context: input.pkg.description,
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
    description: input.pkg.description,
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
    estimateNote: "Estimates are not guaranteed results.",
    creditsPrice: input.pkg.creditsPrice,
    breakdown: [{ label: input.pkg.name, credits: input.pkg.creditsPrice }],
    conditions: "Executed manually by Atai's team. Nothing is published automatically.",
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

  const pkg = await getPricingPackage(input.packageId)
  if (!pkg || !pkg.active) throw new AppError("NOT_FOUND", "That package is not available.", 404)

  const site = await auditableSiteUrl(project, input.businessId)
  if (!site) {
    throw new AppError("VALIDATION", "Prove your domain first — a paid campaign must point at a site you own.", 422)
  }

  const pitch = input.pitch.trim().slice(0, 1000)
  if (pitch.length < 20) {
    throw new AppError("VALIDATION", "Tell us in one sentence what people should know about the business.", 422)
  }

  const request = await createAdRequest({
    userId: input.userId,
    projectId: project.id,
    idempotencyKey: input.idempotencyKey,
    submission: buildPackageSubmission({
      businessName: access.business.name,
      siteUrl: site.url,
      project,
      pkg,
      pitch,
    }),
  })

  // The package *is* the quotation. Issuing it here keeps the price, the
  // duration and the reach estimate identical to what the founder saw.
  await issueProposal({
    requestId: request.id,
    adminId: PACKAGE_ISSUER_ID,
    draft: packageProposalDraft({ project, pkg }),
  })
  await acceptProposal({ requestId: request.id, userId: input.userId })
  const paid = await chargeAdRequest({
    requestId: request.id,
    userId: input.userId,
    idempotencyKey: `${input.idempotencyKey}-pay`,
  })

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
    paid: request.payment?.status === "paid",
    createdAt: request.createdAt,
  }
}

export type AdPackagePurchaseView = ReturnType<typeof adPackageRequestView>
