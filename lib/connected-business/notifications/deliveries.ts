import "server-only"

import { businessNotificationDeliveriesCol } from "@/lib/db/collections"
import { cryptoId } from "@/lib/store/id"

/**
 * A delivery claim is the idempotency guard for a sweep. The unique key index
 * decides a race; the caller releases the claim when nothing was sent so a
 * retry is allowed.
 */
export async function claimNotificationDelivery(input: {
  key: string
  businessId: string
  now?: number
  ttlMs?: number
}): Promise<boolean> {
  const now = input.now ?? Date.now()
  try {
    await (await businessNotificationDeliveriesCol()).insertOne({
      id: `bnd_${cryptoId()}`,
      key: input.key,
      businessId: input.businessId,
      createdAt: now,
      expiresAt: now + (input.ttlMs ?? 8 * 24 * 60 * 60 * 1000),
    })
    return true
  } catch (error) {
    if (typeof error === "object" && error !== null && (error as { code?: number }).code === 11000) {
      return false
    }
    throw error
  }
}

export async function releaseNotificationDelivery(key: string): Promise<void> {
  await (await businessNotificationDeliveriesCol()).deleteOne({ key })
}

/** `2026-W49` — one weekly summary per ISO week, regardless of the run day. */
export function isoWeekKey(at: number): string {
  const date = new Date(at)
  const target = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()))
  const day = target.getUTCDay() || 7
  target.setUTCDate(target.getUTCDate() + 4 - day)
  const yearStart = new Date(Date.UTC(target.getUTCFullYear(), 0, 1))
  const week = Math.ceil(((target.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7)
  return `${target.getUTCFullYear()}-W${String(week).padStart(2, "0")}`
}
