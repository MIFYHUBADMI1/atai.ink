import "server-only"

import { sendMail } from "@/lib/email/mailer"
import { logger } from "@/lib/logging/logger"
import type { BusinessNotificationKind, BusinessNotificationPreferences } from "@/lib/types/business"
import { readBusinessNotificationPreferences } from "./business-preferences"

export type BusinessNotificationResult = "sent" | "skipped" | "failed"

export interface BusinessEmailTemplate {
  subject: string
  html: string
  text: string
}

/**
 * One gate for every business email.
 *
 * Security notices fail open: a preferences read failure must not hide a
 * membership or domain change. The other notices fail closed, because a
 * broken read is not permission to email someone.
 */
export async function sendBusinessNotification(input: {
  businessId: string
  kind: BusinessNotificationKind
  to: string
  template: BusinessEmailTemplate
  send?: typeof sendMail
  read?: (businessId: string) => Promise<BusinessNotificationPreferences | null>
}): Promise<BusinessNotificationResult> {
  const read = input.read ?? readBusinessNotificationPreferences
  let preferences: BusinessNotificationPreferences | null
  try {
    preferences = await read(input.businessId)
  } catch {
    preferences = null
  }

  if (preferences === null) {
    if (input.kind !== "security") return "skipped"
  } else if (!preferences[input.kind]) {
    return "skipped"
  }

  try {
    await (input.send ?? sendMail)({ to: input.to, ...input.template })
    return "sent"
  } catch (error) {
    logger.warn("business.notification", "email delivery failed", {
      businessId: input.businessId,
      kind: input.kind,
      error: error instanceof Error ? error.message : String(error),
    })
    return "failed"
  }
}
