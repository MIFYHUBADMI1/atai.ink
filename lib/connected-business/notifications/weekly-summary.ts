import "server-only"

import { getProductAnalytics } from "@/lib/analytics/product/service"
import { userActor } from "@/lib/business/permissions"
import { businessMembersCol, businessesCol, seoAuditsCol, usersCol } from "@/lib/db/collections"
import { weeklyBusinessSummaryEmail } from "@/lib/email/templates"
import { getAppUrl } from "@/lib/env"
import { logger } from "@/lib/logging/logger"
import { readBusinessNotificationPreferences } from "@/lib/notifications/business-preferences"
import { sendBusinessNotification } from "@/lib/notifications/business-email"
import type { BusinessDoc } from "@/lib/types/business"
import { resolveBusinessAnchor } from "../anchor"
import { claimNotificationDelivery, isoWeekKey, releaseNotificationDelivery } from "./deliveries"

export interface WeeklySummaryReport {
  businesses: number
  sent: number
  skipped: number
  failed: number
}

const SETUP_STEPS = 9

async function ownerContact(userId: string): Promise<{ email: string; name: string }> {
  const user = await (await usersCol()).findOne(
    { id: userId, deletedAt: { $exists: false }, banned: { $ne: true }, suspended: { $ne: true } },
    { projection: { email: 1, name: 1 } },
  )
  const email = typeof user?.email === "string" ? user.email : ""
  const name =
    typeof user?.name === "string" && user.name.trim() ? user.name.trim().split(" ")[0] : "there"
  return { email, name }
}

async function latestSeoScore(projectId: string): Promise<number | null> {
  const audit = await (await seoAuditsCol()).findOne(
    { projectId, status: "completed", auditScore: { $exists: true } },
    { sort: { completedAt: -1, createdAt: -1 }, projection: { auditScore: 1 } },
  )
  const value = audit?.auditScore?.value
  return typeof value === "number" ? value : null
}

function setupProgress(business: BusinessDoc): { done: number; total: number } {
  const manual = Object.keys(business.onboarding?.steps ?? {}).length
  return { done: Math.min(SETUP_STEPS, manual + 1), total: SETUP_STEPS }
}

/**
 * One summary per business per ISO week, sent on the first sweep of the week.
 * The delivery claim makes a second run (or a retried route) a no-op.
 */
export async function runWeeklyBusinessSummarySweep(
  options: { now?: number } = {},
): Promise<WeeklySummaryReport> {
  const now = options.now ?? Date.now()
  const week = isoWeekKey(now)
  const report: WeeklySummaryReport = { businesses: 0, sent: 0, skipped: 0, failed: 0 }
  const owners = await (await businessMembersCol())
    .find({ role: "owner", status: "active" }, { projection: { businessId: 1, userId: 1 } })
    .toArray()
  const seen = new Set<string>()

  for (const owner of owners) {
    if (!owner.businessId || seen.has(owner.businessId)) continue
    seen.add(owner.businessId)
    report.businesses += 1

    const business = await (await businessesCol()).findOne({ id: owner.businessId })
    if (!business || business.status === "archived") {
      report.skipped += 1
      continue
    }

    const preferences = await readBusinessNotificationPreferences(business.id).catch(() => null)
    if (!preferences?.weeklySummary) {
      report.skipped += 1
      continue
    }

    const key = `weekly:${business.id}:${week}`
    if (!(await claimNotificationDelivery({ key, businessId: business.id, now }))) {
      report.skipped += 1
      continue
    }

    let delivered = false
    try {
      const anchor = await resolveBusinessAnchor({
        businessId: business.id,
        actor: userActor(owner.userId),
        permission: "business.read",
      })
      const [summary, seoScore] = await Promise.all([
        getProductAnalytics(anchor.projectId, 7, now),
        latestSeoScore(anchor.projectId).catch(() => null),
      ])
      const setup = setupProgress(business)
      const contact = await ownerContact(owner.userId)
      if (!contact.email) {
        report.skipped += 1
        continue
      }
      const result = await sendBusinessNotification({
        businessId: business.id,
        kind: "weeklySummary",
        to: contact.email,
        template: weeklyBusinessSummaryEmail(contact.name, business.name, {
          sessions: summary.sessions,
          pageViews: summary.pageViews,
          topPage: summary.topPages[0]?.path,
          seoScore,
          setupDone: setup.done,
          setupTotal: setup.total,
          dashboardUrl: `${getAppUrl()}/business/${business.id}`,
        }),
      })
      if (result === "sent") {
        delivered = true
        report.sent += 1
      } else {
        report.skipped += 1
      }
    } catch (error) {
      logger.warn("business.notification", "weekly summary failed", {
        businessId: business.id,
        error: error instanceof Error ? error.message : String(error),
      })
      report.failed += 1
    } finally {
      if (!delivered) await releaseNotificationDelivery(key)
    }
  }

  return report
}
