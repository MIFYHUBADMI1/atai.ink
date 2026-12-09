import { z } from "zod"

import { fail, handleRouteError, ok } from "@/lib/api/respond"
import { requireUser } from "@/lib/auth/session"
import { actorOf, requireWorkspace } from "@/lib/business/http"
import { getBusinessTeamSettings, updateBusinessTeamSettings } from "@/lib/business/team-settings-service"
import { BUSINESS_TEAM_TONES } from "@/lib/business/team-settings"
import { authorizeTeamCustomization, entitlementDenial } from "@/lib/billing/entitlements/require"

const TeamProfileSchema = z
  .object({
    name: z.string().trim().min(1).max(60).optional(),
    role: z.string().trim().min(1).max(120).optional(),
    tone: z.enum(BUSINESS_TEAM_TONES).optional(),
    instructions: z.string().max(1_200).optional(),
  })
  .strip()

const BodySchema = z
  .object({
    seoSpecialist: TeamProfileSchema.optional(),
    analyticsTeam: TeamProfileSchema.optional(),
  })
  .strip()
  .refine(
    (value) => value.seoSpecialist !== undefined || value.analyticsTeam !== undefined,
    "Choose at least one team setting to update.",
  )

export async function GET(_request: Request, { params }: { params: Promise<{ businessId: string }> }) {
  try {
    const user = await requireUser()
    await requireWorkspace(user.id, "read")
    const { businessId } = await params
    const settings = await getBusinessTeamSettings({ businessId, actor: actorOf(user) })
    const denial = entitlementDenial(await authorizeTeamCustomization(user.id))
    return ok({
      settings,
      canCustomize: !denial,
      denial: denial?.message ?? null,
    })
  } catch (error) {
    return handleRouteError("api.businesses.teams.get", error)
  }
}

export async function PATCH(request: Request, { params }: { params: Promise<{ businessId: string }> }) {
  try {
    const user = await requireUser()
    await requireWorkspace(user.id, "write")
    const { businessId } = await params

    const parsed = BodySchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) {
      return fail("VALIDATION", parsed.error.issues[0]?.message ?? "Check the team settings and try again.", 422)
    }

    const denial = entitlementDenial(await authorizeTeamCustomization(user.id))
    if (denial) return fail("PLAN_LIMIT", denial.message, 402)

    const settings = await updateBusinessTeamSettings({
      businessId,
      actor: actorOf(user),
      patch: parsed.data,
    })
    return ok({ settings })
  } catch (error) {
    return handleRouteError("api.businesses.teams.patch", error)
  }
}
