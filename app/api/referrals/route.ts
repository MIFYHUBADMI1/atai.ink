import { ok, fail, handleRouteError } from "@/lib/api/respond"
import { requireUser } from "@/lib/auth/session"
import {
  createReferralLink,
  listReferralLinks,
  normalizeCustomReferralCode,
  REFERRAL_LINK_LIMIT,
  ReferralCodeTakenError,
  ReferralLinkLimitError,
  toReferralLinkView,
} from "@/lib/referrals/links"
import { getReferralsByReferrer, getReferralStats } from "@/lib/referrals/referrals"
import { getPublicBaseUrl } from "@/lib/env"
import { getRewardSettings } from "@/lib/billing/runtime-config"

/**
 * GET /api/referrals
 * Returns the account's up to two referral links, stats, and referral list.
 * Codes are not created here: an account creates one through the explicit
 * confirmation flow below.
 */
export async function GET() {
  try {
    const user = await requireUser()

    const [links, rewards] = await Promise.all([listReferralLinks(user.id), getRewardSettings()])
    const base = getPublicBaseUrl()
    const referralLinks = links.map((link) => ({ ...link, link: `${base}/register?ref=${link.code}` }))
    const stats = await getReferralStats(user.id)

    // Get referrals with limited info (privacy-safe)
    const referrals = await getReferralsByReferrer(user.id)
    const referralList = referrals.map((r) => ({
      id: r.id,
      status: r.status,
      verificationRewardIssued: r.verificationRewardIssued,
      milestoneRewardIssued: r.milestoneRewardIssued,
      eligibleUsage: r.eligibleUsage,
      createdAt: r.createdAt,
    }))

    return ok({
      links: referralLinks,
      limit: REFERRAL_LINK_LIMIT,
      // Kept for older clients: the first active link.
      referralCode: referralLinks[0]?.code ?? null,
      referralLink: referralLinks[0]?.link ?? null,
      stats,
      referrals: referralList,
      rewards,
    })
  } catch (e) {
    return handleRouteError("api.referrals", e)
  }
}

/**
 * POST /api/referrals (and the compatibility PATCH alias)
 * Create one of the account's two referral links. The body must carry the
 * account email and `confirm: true`; the code is optional.
 */
async function createReferral(req: Request) {
  try {
    const user = await requireUser()
    const body = (await req.json().catch(() => ({}))) as {
      code?: unknown
      email?: unknown
      confirm?: unknown
    }

    if (body.confirm !== true) {
      return fail(
        "VALIDATION",
        "Confirm that you understand the two-link limit and the 30-day edit window.",
        422,
      )
    }

    const email = typeof body.email === "string" ? body.email.trim() : ""
    if (!email || email.toLowerCase() !== (user.email ?? "").trim().toLowerCase()) {
      return fail("VALIDATION", "Enter the email address used to sign in to this account.", 422)
    }

    let customCode: string | undefined
    if (typeof body.code === "string" && body.code.trim()) {
      const normalized = normalizeCustomReferralCode(body.code)
      if (!normalized) {
        return fail(
          "VALIDATION",
          "Referral code must start with ATAI- and use 3–30 letters, numbers, or dashes after it.",
          422,
        )
      }
      customCode = normalized
    } else if (body.code !== undefined && body.code !== null && typeof body.code !== "string") {
      return fail("VALIDATION", "Please provide a valid referral code.", 422)
    }

    try {
      const link = await createReferralLink(user.id, customCode)
      const view = { ...toReferralLinkView(link), link: `${getPublicBaseUrl()}/register?ref=${link.code}` }
      return ok({ link: view })
    } catch (e) {
      if (e instanceof ReferralLinkLimitError) {
        return fail("REFERRAL_LINK_LIMIT", e.message, 409)
      }
      if (e instanceof ReferralCodeTakenError) {
        return fail("REFERRAL_CODE_TAKEN", e.message, 422)
      }
      return fail("VALIDATION", e instanceof Error ? e.message : "That referral code is not available.", 422)
    }
  } catch (e) {
    return handleRouteError("api.referrals", e)
  }
}

export async function POST(req: Request) {
  return createReferral(req)
}

/** Kept as a compatibility alias; it creates a link, never updates one. */
export async function PATCH(req: Request) {
  return createReferral(req)
}
