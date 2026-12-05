import { ok, fail, handleRouteError } from "@/lib/api/respond"
import { requireUser } from "@/lib/auth/session"
import {
  createReferralCodeOnce,
  getReferralCode,
  getReferralsByReferrer,
  getReferralStats,
  normalizeCustomReferralCode,
  ReferralCodeLockedError,
} from "@/lib/referrals/referrals"
import { getPublicBaseUrl } from "@/lib/env"
import { getRewardSettings } from "@/lib/billing/runtime-config"

/**
 * GET /api/referrals
 * Returns the current user's referral code, link, stats, and referral list.
 * The code is not created here: an account gets one only through the explicit
 * confirmation flow below.
 */
export async function GET() {
  try {
    const user = await requireUser()

    const [referralCode, rewards] = await Promise.all([getReferralCode(user.id), getRewardSettings()])
    const referralLink = referralCode ? `${getPublicBaseUrl()}/register?ref=${referralCode}` : null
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
      referralCode,
      referralLink,
      stats,
      referrals: referralList,
      rewards,
    })
  } catch (e) {
    return handleRouteError("api.referrals", e)
  }
}

/**
 * POST /api/referrals (and the deprecated PATCH alias)
 * Create the caller's one permanent referral code. The body must carry the
 * account email and `confirm: true`; the code is optional. A second attempt is
 * refused with 409 rather than replacing the first code.
 */
async function createReferral(req: Request) {
  try {
    const user = await requireUser()
    const body = (await req.json().catch(() => ({}))) as {
      code?: unknown
      auto?: unknown
      email?: unknown
      confirm?: unknown
    }

    if (body.confirm !== true) {
      return fail(
        "VALIDATION",
        "Confirm that you understand this is the only referral link you can create for this account.",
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
      const code = await createReferralCodeOnce(user.id, customCode)
      return ok({ referralCode: code, referralLink: `${getPublicBaseUrl()}/register?ref=${code}` })
    } catch (e) {
      if (e instanceof ReferralCodeLockedError) {
        return fail("REFERRAL_CODE_LOCKED", e.message, 409)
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

/** Kept as a compatibility alias; it never updates an existing code. */
export async function PATCH(req: Request) {
  return createReferral(req)
}
