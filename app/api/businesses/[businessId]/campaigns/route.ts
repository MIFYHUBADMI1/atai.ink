import "server-only"

import { z } from "zod"

import { fail, handleRouteError, ok } from "@/lib/api/respond"
import { requireUser } from "@/lib/auth/session"
import { actorOf, requireWorkspace } from "@/lib/business/http"
import {
  createCampaignForBusiness,
  listCampaignsForBusiness,
} from "@/lib/connected-business/campaigns"

/**
 * Campaigns for one connected business.
 *
 * The store lives on the anchor project, so these routes are the business's
 * only way in: the project id never reaches the browser, and the membership
 * check decides who may read and who may launch. Creating a campaign is free —
 * nothing is charged, sent or spent.
 */

const ChannelSchema = z.enum(["email", "social", "content", "seo", "referral", "other"])

const BodySchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    /** `manual` (the default) or a package type the business has bought. */
    kind: z.enum(["manual", "seo_package"]).optional(),
    objective: z.string().trim().max(2000).optional(),
    channels: z.array(ChannelSchema).max(6).optional(),
    plannedBudgetCents: z.number().int().min(0).max(1_000_000_000).nullish(),
    utmCampaign: z.string().trim().max(64).nullish(),
    startDate: z.number().int().min(0).nullish(),
    endDate: z.number().int().min(0).nullish(),
    notes: z.string().trim().max(2000).optional(),
  })
  .strip()

export async function GET(_req: Request, { params }: { params: Promise<{ businessId: string }> }) {
  try {
    const user = await requireUser()
    await requireWorkspace(user.id, "read")
    const { businessId } = await params
    const campaigns = await listCampaignsForBusiness({ businessId, actor: actorOf(user) })
    return ok({ campaigns })
  } catch (e) {
    return handleRouteError("api.businesses.campaigns.get", e)
  }
}

export async function POST(req: Request, { params }: { params: Promise<{ businessId: string }> }) {
  try {
    const user = await requireUser()
    await requireWorkspace(user.id, "write")
    const { businessId } = await params

    const parsed = BodySchema.safeParse(await req.json().catch(() => ({})))
    if (!parsed.success) return fail("VALIDATION", "Give the campaign a name before saving it.", 422)

    const campaign = await createCampaignForBusiness({ businessId, actor: actorOf(user), ...parsed.data })
    return ok({ campaign }, { status: 201 })
  } catch (e) {
    return handleRouteError("api.businesses.campaigns.post", e)
  }
}
