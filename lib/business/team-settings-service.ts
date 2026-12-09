import "server-only"

import { businessesCol } from "@/lib/db/collections"
import { AppError } from "@/lib/errors"
import { requireBusinessAccess } from "./access"
import {
  resolveBusinessTeamSettings,
  validateTeamProfilePatch,
} from "./team-settings"
import type {
  BusinessTeamKey,
  BusinessTeamProfile,
  BusinessTeamSettings,
} from "@/lib/types/business"
import type { Actor } from "./permissions"

/**
 * Persistence for the business's two specialist team profiles.
 *
 * The profiles live on the business document because they belong to the
 * business, not to the member who edited them. Reads are tolerant; writes
 * validate the patch and require `business.manage`, the same permission that
 * changes the business profile.
 */
export interface BusinessTeamPatch {
  seoSpecialist?: Partial<BusinessTeamProfile>
  analyticsTeam?: Partial<BusinessTeamProfile>
}

export async function getBusinessTeamSettings(input: {
  businessId: string
  actor: Actor
}): Promise<BusinessTeamSettings> {
  const access = await requireBusinessAccess({
    businessId: input.businessId,
    actor: input.actor,
    permission: "business.read",
  })
  return resolveBusinessTeamSettings(access.business.teamSettings)
}

export async function updateBusinessTeamSettings(input: {
  businessId: string
  actor: Actor
  patch: BusinessTeamPatch
  now?: number
}): Promise<BusinessTeamSettings> {
  const access = await requireBusinessAccess({
    businessId: input.businessId,
    actor: input.actor,
    permission: "business.manage",
  })

  const keys = (Object.keys(input.patch) as BusinessTeamKey[]).filter(
    (key) => input.patch[key] !== undefined,
  )
  if (keys.length === 0) throw new AppError("VALIDATION", "Choose at least one team setting to update.")

  for (const key of keys) {
    const message = validateTeamProfilePatch(key, input.patch[key] ?? {})
    if (message) throw new AppError("VALIDATION", message)
  }

  const col = await businessesCol()
  const resolved = resolveBusinessTeamSettings(access.business.teamSettings)
  const now = input.now ?? Date.now()
  const merged = resolveBusinessTeamSettings({
    seoSpecialist: { ...resolved.seoSpecialist, ...input.patch.seoSpecialist },
    analyticsTeam: { ...resolved.analyticsTeam, ...input.patch.analyticsTeam },
    updatedAt: now,
    updatedBy: input.actor.id,
  })
  if (input.patch.seoSpecialist) merged.seoSpecialist.updatedAt = now
  if (input.patch.analyticsTeam) merged.analyticsTeam.updatedAt = now

  const result = await col.updateOne(
    { id: input.businessId },
    { $set: { teamSettings: merged, updatedAt: now } },
  )
  if (result.matchedCount === 0) throw new AppError("BUSINESS_NOT_FOUND")
  return merged
}
