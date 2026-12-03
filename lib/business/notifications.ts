import "server-only"

import { AppError } from "@/lib/errors"
import { businessNotificationPreferencesCol } from "@/lib/db/collections"
import { cryptoId } from "@/lib/store/id"
import {
  BUSINESS_NOTIFICATION_KINDS,
  type BusinessNotificationPreferences,
  type BusinessNotificationPreferencesDoc,
} from "@/lib/types/business"
import { requireBusinessAccess } from "./access"
import type { Actor } from "./permissions"

/** One gated write for the four notification switches. */
export async function updateBusinessNotificationPreferences(input: {
  businessId: string
  actor: Actor
  patch: Partial<BusinessNotificationPreferences>
  now?: number
}): Promise<BusinessNotificationPreferencesDoc> {
  await requireBusinessAccess({
    businessId: input.businessId,
    actor: input.actor,
    permission: "business.manage",
  })

  const patch: Partial<BusinessNotificationPreferences> = {}
  for (const kind of BUSINESS_NOTIFICATION_KINDS) {
    const value = input.patch[kind]
    if (value !== undefined) {
      if (typeof value !== "boolean") throw new AppError("VALIDATION", "Notification preferences must be on or off.")
      patch[kind] = value
    }
  }
  if (Object.keys(patch).length === 0) {
    throw new AppError("VALIDATION", "Choose at least one notification setting.")
  }

  const now = input.now ?? Date.now()
  const col = await businessNotificationPreferencesCol()
  await col.updateOne(
    { businessId: input.businessId },
    {
      $setOnInsert: {
        id: `bnp_${cryptoId()}`,
        businessId: input.businessId,
        weeklySummary: true,
        lowCredits: true,
        connectionFailures: true,
        security: true,
        createdAt: now,
      },
      $set: { ...patch, updatedBy: input.actor.id, updatedAt: now },
    },
    { upsert: true },
  )

  const row = await col.findOne({ businessId: input.businessId })
  if (!row) throw new AppError("BUSINESS_NOT_FOUND")
  return row
}
