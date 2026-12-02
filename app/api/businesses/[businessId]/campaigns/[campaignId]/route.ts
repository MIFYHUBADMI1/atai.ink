import "server-only"

import { z } from "zod"

import { fail, handleRouteError, ok } from "@/lib/api/respond"
import { requireUser } from "@/lib/auth/session"
import { actorOf, requireWorkspace } from "@/lib/business/http"
import { setCampaignStatusForBusiness } from "@/lib/connected-business/campaigns"

/**
 * One campaign's lifecycle, addressed by business.
 *
 * Only the status is writable here: the plan is created whole, and every
 * transition is validated by the store (a completed campaign cannot be
 * resurrected, a draft can only go live or be cancelled).
 */

const BodySchema = z
  .object({ status: z.enum(["draft", "active", "paused", "completed", "cancelled"]) })
  .strip()

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ businessId: string; campaignId: string }> },
) {
  try {
    const user = await requireUser()
    await requireWorkspace(user.id, "write")
    const { businessId, campaignId } = await params

    const parsed = BodySchema.safeParse(await req.json().catch(() => ({})))
    if (!parsed.success) return fail("VALIDATION", "Unknown campaign status.", 422)

    const campaign = await setCampaignStatusForBusiness({
      businessId,
      actor: actorOf(user),
      campaignId,
      status: parsed.data.status,
    })
    return ok({ campaign })
  } catch (e) {
    return handleRouteError("api.businesses.campaigns.patch", e)
  }
}
