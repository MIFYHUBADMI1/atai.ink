import "server-only"

import { getBalance } from "@/lib/billing/credit-service"
import { LOW_CREDITS_THRESHOLD } from "@/lib/billing/low-credits"
import { businessMembersCol, businessesCol, subscriptionRecordsCol, usersCol } from "@/lib/db/collections"
import { lowCreditsEmail } from "@/lib/email/templates"
import { getAppUrl } from "@/lib/env"
import { logger } from "@/lib/logging/logger"
import { readBusinessNotificationPreferences } from "@/lib/notifications/business-preferences"
import { sendBusinessNotification } from "@/lib/notifications/business-email"
import { claimNotificationDelivery, releaseNotificationDelivery } from "./deliveries"

export interface LowCreditsReport {
  users: number
  sent: number
  skipped: number
  failed: number
}

function dayKey(at: number): string {
  return new Date(at).toISOString().slice(0, 10)
}

/**
 * Paid accounts only: a free account has no allowance to run low on. One email
 * per account per day, and only when at least one of its businesses has the
 * low-credit notice switched on.
 */
export async function runLowCreditsSweep(options: { now?: number } = {}): Promise<LowCreditsReport> {
  const now = options.now ?? Date.now()
  const report: LowCreditsReport = { users: 0, sent: 0, skipped: 0, failed: 0 }
  const paid = await (await subscriptionRecordsCol())
    .find(
      {
        status: { $in: ["active", "trialing", "past_due"] },
        $or: [{ commercialPlanId: { $ne: "explorer" } }, { planId: { $ne: "explorer" } }],
      },
      { projection: { userId: 1 } },
    )
    .toArray()
  const userIds = [...new Set(paid.map((row) => row.userId).filter(Boolean))]

  for (const userId of userIds) {
    report.users += 1
    try {
      const balance = await getBalance(userId)
      if (balance.total > LOW_CREDITS_THRESHOLD) {
        report.skipped += 1
        continue
      }

      const memberships = await (await businessMembersCol())
        .find({ userId, role: "owner", status: "active" }, { projection: { businessId: 1 } })
        .toArray()
      const businessIds = memberships.map((row) => row.businessId).filter(Boolean)
      if (businessIds.length === 0) {
        report.skipped += 1
        continue
      }

      const preferences = await Promise.all(
        businessIds.map((businessId) =>
          readBusinessNotificationPreferences(businessId).catch(() => null),
        ),
      )
      if (!preferences.some((preference) => preference?.lowCredits)) {
        report.skipped += 1
        continue
      }

      const user = await (await usersCol()).findOne(
        { id: userId, deletedAt: { $exists: false }, banned: { $ne: true }, suspended: { $ne: true } },
        { projection: { email: 1, name: 1 } },
      )
      const email = typeof user?.email === "string" ? user.email : ""
      if (!email) {
        report.skipped += 1
        continue
      }

      const key = `low-credits:${userId}:${dayKey(now)}`
      if (!(await claimNotificationDelivery({ key, businessId: businessIds[0], now, ttlMs: 2 * 86_400_000 }))) {
        report.skipped += 1
        continue
      }

      let delivered = false
      try {
        const businesses = await (await businessesCol())
          .find({ id: { $in: businessIds } }, { projection: { name: 1 } })
          .toArray()
        const name =
          typeof user?.name === "string" && user.name.trim() ? user.name.trim().split(" ")[0] : "there"
        const result = await sendBusinessNotification({
          businessId: businessIds[0],
          kind: "lowCredits",
          to: email,
          template: lowCreditsEmail(name, businesses.map((row) => row.name), {
            balance: balance.total,
            threshold: LOW_CREDITS_THRESHOLD,
            billingUrl: `${getAppUrl()}/settings/billing`,
          }),
        })
        if (result === "sent") {
          delivered = true
          report.sent += 1
        } else {
          report.skipped += 1
        }
      } finally {
        if (!delivered) await releaseNotificationDelivery(key)
      }
    } catch (error) {
      logger.warn("business.notification", "low-credit email failed", {
        userId,
        error: error instanceof Error ? error.message : String(error),
      })
      report.failed += 1
    }
  }

  return report
}
