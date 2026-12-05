import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("@/lib/billing/entitlements/require", () => ({
  authorizeAds: vi.fn(async () => null),
  entitlementDenial: (check: unknown) => check ?? null,
}))


/**
 * Advertising packages inside a connected business.
 *
 * The engine is the existing ads flow; what these tests pin is the bridge:
 * the campaign targets the address we proved, the package *is* the quotation,
 * and only the account that owns the anchor project can pay for it.
 */

vi.mock("server-only", () => ({}))

const {
  requireBusinessAccess,
  resolveBusinessAnchorProject,
  auditableSiteUrl,
  createAdRequest,
  transitionAdRequest,
  issueProposal,
  acceptProposal,
  chargeAdRequest,
  getPricingPackage,
  getAdRequestByIdempotencyKey,
  listPaidAdPackageRequestsForBusiness,
  adCampaignRequestsCol,
  updateOne,
  runningPromotionForPackage,
} = await vi.hoisted(() => ({
  requireBusinessAccess: vi.fn(),
  resolveBusinessAnchorProject: vi.fn(),
  auditableSiteUrl: vi.fn(),
  createAdRequest: vi.fn(),
  transitionAdRequest: vi.fn(),
  issueProposal: vi.fn(),
  acceptProposal: vi.fn(),
  chargeAdRequest: vi.fn(),
  getPricingPackage: vi.fn(),
  getAdRequestByIdempotencyKey: vi.fn(),
  listPaidAdPackageRequestsForBusiness: vi.fn(),
  adCampaignRequestsCol: vi.fn(),
  updateOne: vi.fn(async () => ({ matchedCount: 1 })),
  runningPromotionForPackage: vi.fn(),
}))

vi.mock("@/lib/business/access", () => ({ requireBusinessAccess }))
vi.mock("@/lib/connected-business/anchor", () => ({ resolveBusinessAnchorProject }))
vi.mock("@/lib/connected-business/site-url", () => ({ auditableSiteUrl }))
vi.mock("@/lib/marketing/ads/requests", () => ({
  createAdRequest,
  getAdRequestByIdempotencyKey,
  listPaidAdPackageRequestsForBusiness,
}))
vi.mock("@/lib/db/ads-collections", () => ({ adCampaignRequestsCol }))
vi.mock("@/lib/connected-business/promotions", () => ({ runningPromotionForPackage }))
vi.mock("@/lib/marketing/ads/lifecycle", () => ({ issueProposal, acceptProposal, transitionAdRequest }))
vi.mock("@/lib/marketing/ads/billing", () => ({ chargeAdRequest }))
vi.mock("@/lib/marketing/ads/pricing", () => ({
  getPricingPackage,
  listPricingPackages: vi.fn(async () => []),
}))

import {
  PACKAGE_ISSUER_ID,
  adPackageRequestView,
  buildPackageSubmission,
  packageProposalDraft,
  purchaseAdPackage,
} from "@/lib/connected-business/ads-packages"
import type { AdPricingPackageDoc } from "@/lib/types/ads"
import type { MirrorProject } from "@/lib/types/project"

const pkg = {
  id: "pkg_reach",
  name: "Reach Starter",
  description: "Two weeks of paid social, prepared and run by Atai.",
  durationDays: 14,
  creditsPrice: 9000,
  estimatedImpressionsMin: 20_000,
  estimatedImpressionsMax: 40_000,
  channels: ["Instagram", "Facebook"],
  active: true,
  createdAt: 1,
  updatedAt: 1,
} as unknown as AdPricingPackageDoc

const project = {
  id: "proj_anchor",
  userId: "user_owner",
  name: "Northwind Coffee",
  intake: {
    targetCustomers: "Independent cafés in Leeds",
    assessment: {
      result: {
        understanding: "A neighbourhood roastery selling beans and subscriptions.",
        priorities: [{ title: "Repeat orders" }, { title: "Local awareness" }],
      },
    },
  },
} as unknown as MirrorProject

const CHARGE_AT = Date.UTC(2026, 0, 7, 12, 0, 0)
const DAY_MS = 24 * 60 * 60 * 1000

beforeEach(() => {
  vi.clearAllMocks()
  requireBusinessAccess.mockResolvedValue({ business: { id: "biz_1", name: "Northwind Coffee" } })
  resolveBusinessAnchorProject.mockResolvedValue({ project, ownerId: "user_owner" })
  auditableSiteUrl.mockResolvedValue({ url: "https://northwind.coffee", source: "verified" })
  getPricingPackage.mockResolvedValue(pkg)
  getAdRequestByIdempotencyKey.mockResolvedValue(null)
  listPaidAdPackageRequestsForBusiness.mockResolvedValue([])
  runningPromotionForPackage.mockResolvedValue(null)
  adCampaignRequestsCol.mockResolvedValue({ updateOne })
  createAdRequest.mockImplementation(async (input: { requestId?: string }) => ({
    id: "adreq_1",
    status: "submitted",
    ...input,
  }))
  transitionAdRequest.mockResolvedValue({ id: "adreq_1", status: "under_review" })
  issueProposal.mockResolvedValue({
    id: "adreq_1",
    status: "awaiting_approval",
    proposal: { title: pkg.name, creditsPrice: 9000, duration: "14 days" },
  })
  acceptProposal.mockResolvedValue({
    id: "adreq_1",
    status: "awaiting_payment",
    proposal: { title: pkg.name, creditsPrice: 9000, duration: "14 days" },
  })
  chargeAdRequest.mockResolvedValue({
    id: "adreq_1",
    status: "approved",
    proposal: { title: pkg.name, creditsPrice: 9000, duration: "14 days" },
    payment: { status: "paid", chargedAt: CHARGE_AT },
    preferences: { objective: pkg.name },
    createdAt: 5,
  })
})

describe("buildPackageSubmission", () => {
  it("targets the proved address, never a typed one", () => {
    const submission = buildPackageSubmission({
      businessName: "Northwind Coffee",
      siteUrl: "https://northwind.coffee",
      project,
      pkg,
      pitch: "  We roast in Leeds and deliver beans the next day.  ",
    })
    expect(submission.business.liveUrl).toBe("https://northwind.coffee")
    expect(submission.promote.pitch).toBe("We roast in Leeds and deliver beans the next day.")
    expect(submission.preferences.budgetNote).toBe("9000 Atai Credits")
    expect(submission.preferences.duration).toBe("14 days")
    expect(submission.preferences.channels).toEqual(["Instagram", "Facebook"])
  })

  it("carries all six acknowledgements the purchase dialog collected", () => {
    const { confirmations } = buildPackageSubmission({
      businessName: "Northwind Coffee",
      siteUrl: "https://northwind.coffee",
      project,
      pkg,
      pitch: "A pitch long enough to pass the route.",
    })
    expect(Object.values(confirmations).every(Boolean)).toBe(true)
    expect(Object.keys(confirmations)).toHaveLength(6)
  })

  it("uses the assessment as context when there is one", () => {
    const submission = buildPackageSubmission({
      businessName: "Northwind Coffee",
      siteUrl: "https://northwind.coffee",
      project,
      pkg,
      pitch: "A pitch long enough to pass the route.",
    })
    expect(submission.business.description).toContain("neighbourhood roastery")
    expect(submission.audience.who).toContain("Independent cafés")
    expect(submission.audience.who).toContain("Repeat orders")
  })
})

describe("packageProposalDraft", () => {
  it("issues the price, duration and reach the founder was shown", () => {
    const draft = packageProposalDraft({ project, pkg })
    expect(draft.creditsPrice).toBe(9000)
    expect(draft.duration).toBe("14 days")
    expect(draft.estimatedImpressionsMin).toBe(20_000)
    expect(draft.estimatedImpressionsMax).toBe(40_000)
    expect(draft.packageId).toBe("pkg_reach")
    expect(draft.breakdown).toEqual([{ label: pkg.name, credits: 9000 }])
  })
})

describe("purchaseAdPackage", () => {
  const input = {
    businessId: "biz_1",
    userId: "user_owner",
    packageId: pkg.id,
    pitch: "We roast in Leeds and deliver beans the next day.",
    idempotencyKey: "adpkg_key_12345",
  }

  it("moves a submitted request into review before quoting", async () => {
    await purchaseAdPackage(input)

    expect(transitionAdRequest).toHaveBeenCalledWith(
      expect.objectContaining({ requestId: "adreq_1", to: "under_review", notify: false }),
    )
    expect(transitionAdRequest.mock.invocationCallOrder[0]).toBeLessThan(
      issueProposal.mock.invocationCallOrder[0],
    )
  })

  it("does not re-quote or move a retried request backwards", async () => {
    createAdRequest.mockResolvedValue({
      id: "adreq_1",
      status: "awaiting_payment",
      proposal: { title: pkg.name, creditsPrice: 9000, duration: "14 days" },
    })

    await purchaseAdPackage(input)

    expect(transitionAdRequest).not.toHaveBeenCalled()
    expect(issueProposal).not.toHaveBeenCalled()
    expect(acceptProposal).not.toHaveBeenCalled()
    expect(chargeAdRequest).toHaveBeenCalledTimes(1)
  })

  it("creates, reviews, quotes, accepts and charges in that order", async () => {
    const result = await purchaseAdPackage(input)

    expect(createAdRequest).toHaveBeenCalledTimes(1)
    expect(createAdRequest).toHaveBeenCalledWith(
      expect.objectContaining({ surface: "business", businessId: "biz_1" }),
    )
    expect(transitionAdRequest).toHaveBeenCalledTimes(1)
    expect(issueProposal).toHaveBeenCalledTimes(1)
    expect(acceptProposal).toHaveBeenCalledTimes(1)
    expect(chargeAdRequest).toHaveBeenCalledTimes(1)

    const order = [
      createAdRequest.mock.invocationCallOrder[0],
      transitionAdRequest.mock.invocationCallOrder[0],
      issueProposal.mock.invocationCallOrder[0],
      acceptProposal.mock.invocationCallOrder[0],
      chargeAdRequest.mock.invocationCallOrder[0],
    ]
    expect(order).toEqual([...order].sort((a, b) => a - b))

    expect(issueProposal.mock.calls[0][0]).toMatchObject({ adminId: PACKAGE_ISSUER_ID })
    expect(result.package.creditsPrice).toBe(9000)
    expect(result.request.id).toBe("adreq_1")
  })

  it("refuses a member who does not own the anchor project", async () => {
    resolveBusinessAnchorProject.mockResolvedValue({ project, ownerId: "user_owner" })
    await expect(purchaseAdPackage({ ...input, userId: "user_member" })).rejects.toMatchObject({
      code: "BUSINESS_FORBIDDEN",
    })
    expect(createAdRequest).not.toHaveBeenCalled()
  })

  it("refuses when no address has been proved", async () => {
    auditableSiteUrl.mockResolvedValue(null)
    await expect(purchaseAdPackage(input)).rejects.toMatchObject({ status: 422 })
    expect(createAdRequest).not.toHaveBeenCalled()
  })

  it("refuses an inactive or unknown package before any work", async () => {
    getPricingPackage.mockResolvedValue({ ...pkg, active: false })
    await expect(purchaseAdPackage(input)).rejects.toMatchObject({ code: "NOT_FOUND" })
    expect(createAdRequest).not.toHaveBeenCalled()
  })

  it("refuses a pitch that says nothing", async () => {
    await expect(purchaseAdPackage({ ...input, pitch: "hi" })).rejects.toMatchObject({ status: 422 })
    expect(createAdRequest).not.toHaveBeenCalled()
  })

  it("snapshots the promotion window at charge time", async () => {
    const result = await purchaseAdPackage(input)

    expect(result.request.promotionDays).toBe(14)
    expect(result.request.promotionEndsAt).toBe(CHARGE_AT + 14 * DAY_MS)
    expect(updateOne).toHaveBeenCalledWith(
      { id: "adreq_1" },
      {
        $set: expect.objectContaining({
          promotionDays: 14,
          promotionEndsAt: CHARGE_AT + 14 * DAY_MS,
        }),
      },
    )
  })

  it("refuses a second purchase while the package is still running", async () => {
    runningPromotionForPackage.mockResolvedValue({
      id: "adr_old",
      source: "ad_package",
      packageId: pkg.id,
      packageName: pkg.name,
      purchasedAt: CHARGE_AT,
      durationDays: 14,
      endsAt: CHARGE_AT + 14 * DAY_MS,
      active: true,
      daysLeft: 14,
    })

    await expect(
      purchaseAdPackage({ ...input, idempotencyKey: "adpkg_second_12345" }),
    ).rejects.toMatchObject({ code: "PROMOTION_ACTIVE", status: 409 })
    expect(createAdRequest).not.toHaveBeenCalled()
  })

  it("refuses a key that belongs to another package", async () => {
    getAdRequestByIdempotencyKey.mockResolvedValue({
      id: "adreq_other",
      userId: "user_owner",
      businessId: "biz_1",
      proposal: { packageId: "pkg_other" },
    })

    await expect(purchaseAdPackage(input)).rejects.toMatchObject({ status: 409 })
    expect(createAdRequest).not.toHaveBeenCalled()
  })

  it("lets a retried request through while the package is running", async () => {
    runningPromotionForPackage.mockResolvedValue({
      id: "adr_1",
      source: "ad_package",
      packageId: pkg.id,
      packageName: pkg.name,
      purchasedAt: CHARGE_AT,
      durationDays: 14,
      endsAt: CHARGE_AT + 14 * DAY_MS,
      active: true,
      daysLeft: 14,
    })
    getAdRequestByIdempotencyKey.mockResolvedValue({
      id: "adreq_1",
      userId: "user_owner",
      businessId: "biz_1",
      status: "approved",
    })

    await purchaseAdPackage(input)

    expect(runningPromotionForPackage).not.toHaveBeenCalled()
    expect(createAdRequest).toHaveBeenCalledTimes(1)
  })
})

describe("adPackageRequestView", () => {
  it("shows the founder the price they paid, not internal fields", () => {
    const view = adPackageRequestView({
      id: "adreq_1",
      status: "approved",
      proposal: {
        title: pkg.name,
        creditsPrice: 9000,
        duration: "14 days",
        estimatedImpressionsMin: 20_000,
        estimatedImpressionsMax: 40_000,
      },
      payment: { status: "paid" },
      preferences: { objective: pkg.name },
      createdAt: 5,
    } as never)

    expect(view).toEqual({
      id: "adreq_1",
      status: "approved",
      title: pkg.name,
      creditsPrice: 9000,
      duration: "14 days",
      estimatedImpressionsMin: 20_000,
      estimatedImpressionsMax: 40_000,
      promotionEndsAt: null,
      paid: true,
      createdAt: 5,
    })
  })
})
