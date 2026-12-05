import { fail, handleRouteError, ok } from "@/lib/api/respond"
import { requireUser } from "@/lib/auth/session"
import {
  deleteReferralLink,
  ReferralCodeTakenError,
  ReferralLinkLockedError,
  ReferralLinkNotFoundError,
  toReferralLinkView,
  updateReferralLink,
} from "@/lib/referrals/links"
import { getPublicBaseUrl } from "@/lib/env"

/**
 * PATCH /api/referrals/:linkId
 * Change a link's code while it is inside its 30-day edit window.
 */
export async function PATCH(req: Request, { params }: { params: Promise<{ linkId: string }> }) {
  try {
    const user = await requireUser()
    const { linkId } = await params
    const body = (await req.json().catch(() => ({}))) as { code?: unknown }
    if (typeof body.code !== "string" || !body.code.trim()) {
      return fail("VALIDATION", "Enter a referral code.", 422)
    }

    try {
      const link = await updateReferralLink(user.id, linkId, body.code)
      const view = { ...toReferralLinkView(link), link: `${getPublicBaseUrl()}/register?ref=${link.code}` }
      return ok({ link: view })
    } catch (e) {
      if (e instanceof ReferralLinkNotFoundError) {
        return fail("REFERRAL_LINK_NOT_FOUND", e.message, 404)
      }
      if (e instanceof ReferralLinkLockedError) {
        return fail("REFERRAL_LINK_LOCKED", e.message, 409)
      }
      if (e instanceof ReferralCodeTakenError) {
        return fail("REFERRAL_CODE_TAKEN", e.message, 422)
      }
      return fail("VALIDATION", e instanceof Error ? e.message : "That referral code is not available.", 422)
    }
  } catch (e) {
    return handleRouteError("api.referrals.link.update", e)
  }
}

/**
 * DELETE /api/referrals/:linkId
 * Delete a link and free its slot. Deleting is allowed after the edit window;
 * only changing the code is locked.
 */
export async function DELETE(_req: Request, { params }: { params: Promise<{ linkId: string }> }) {
  try {
    const user = await requireUser()
    const { linkId } = await params
    try {
      await deleteReferralLink(user.id, linkId)
      return ok({ id: linkId, deleted: true })
    } catch (e) {
      if (e instanceof ReferralLinkNotFoundError) {
        return fail("REFERRAL_LINK_NOT_FOUND", e.message, 404)
      }
      throw e
    }
  } catch (e) {
    return handleRouteError("api.referrals.link.delete", e)
  }
}
