import "server-only"

import { businessNotificationPreferencesCol } from "@/lib/db/collections"
import type { BusinessNotificationPreferences } from "@/lib/types/business"

/**
 * Defaults are all on: a founder who never opens Settings still hears about
 * the things that affect the business. A missing row is not "off".
 */
export const DEFAULT_BUSINESS_NOTIFICATION_PREFERENCES: BusinessNotificationPreferences = {
  weeklySummary: true,
  lowCredits: true,
  connectionFailures: true,
  security: true,
}

/**
 * Merge the stored row over the defaults. A read failure returns null so the
 * caller can choose fail-open (security) or fail-closed (the rest).
 */
export async function readBusinessNotificationPreferences(
  businessId: string,
): Promise<BusinessNotificationPreferences | null> {
  try {
    const row = await (await businessNotificationPreferencesCol()).findOne({ businessId })
    if (!row) return { ...DEFAULT_BUSINESS_NOTIFICATION_PREFERENCES }
    return {
      weeklySummary: row.weeklySummary !== false,
      lowCredits: row.lowCredits !== false,
      connectionFailures: row.connectionFailures !== false,
      security: row.security !== false,
    }
  } catch {
    return null
  }
}
