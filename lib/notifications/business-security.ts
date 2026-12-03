import "server-only"

import { businessMembersCol, businessesCol, usersCol } from "@/lib/db/collections"
import { businessSecurityEmail, connectionFailureEmail } from "@/lib/email/templates"
import { getAppUrl } from "@/lib/env"
import { logger } from "@/lib/logging/logger"
import { sendBusinessNotification, type BusinessNotificationResult } from "./business-email"

interface OwnerRecipient {
  userId: string
  email: string
  name: string
  businessName: string
}

async function ownerOf(businessId: string): Promise<OwnerRecipient | null> {
  const owner = await (await businessMembersCol()).findOne({
    businessId,
    role: "owner",
    status: "active",
  })
  if (!owner) return null

  const [user, business] = await Promise.all([
    (await usersCol()).findOne(
      { id: owner.userId, deletedAt: { $exists: false }, banned: { $ne: true }, suspended: { $ne: true } },
      { projection: { email: 1, name: 1 } },
    ),
    (await businessesCol()).findOne({ id: businessId }, { projection: { name: 1 } }),
  ])
  const email = typeof user?.email === "string" ? user.email : ""
  if (!email) return null
  const name = typeof user?.name === "string" && user.name.trim() ? user.name.trim().split(" ")[0] : "there"
  return { userId: owner.userId, email, name, businessName: business?.name ?? "this business" }
}

/**
 * Best-effort security notice. A failure here must never change the operation
 * that triggered it, and the owner is never told about their own action.
 */
export async function notifyBusinessSecurityEvent(input: {
  businessId: string
  actorId: string
  detail: string
}): Promise<BusinessNotificationResult> {
  try {
    const owner = await ownerOf(input.businessId)
    if (!owner || owner.userId === input.actorId) return "skipped"
    return await sendBusinessNotification({
      businessId: input.businessId,
      kind: "security",
      to: owner.email,
      template: businessSecurityEmail(owner.name, owner.businessName, {
        detail: input.detail,
        settingsUrl: `${getAppUrl()}/business/${input.businessId}/settings`,
      }),
    })
  } catch (error) {
    logger.warn("business.notification", "security notice failed", {
      businessId: input.businessId,
      error: error instanceof Error ? error.message : String(error),
    })
    return "failed"
  }
}

/** A domain that stopped proving itself is a connection problem, not a security one. */
export async function notifyBusinessConnectionFailure(input: {
  businessId: string
  hostname: string
  reason: string
}): Promise<BusinessNotificationResult> {
  try {
    const owner = await ownerOf(input.businessId)
    if (!owner) return "skipped"
    return await sendBusinessNotification({
      businessId: input.businessId,
      kind: "connectionFailures",
      to: owner.email,
      template: connectionFailureEmail(owner.name, owner.businessName, {
        hostname: input.hostname,
        reason: input.reason,
        connectionUrl: `${getAppUrl()}/business/${input.businessId}/connection`,
      }),
    })
  } catch (error) {
    logger.warn("business.notification", "connection notice failed", {
      businessId: input.businessId,
      error: error instanceof Error ? error.message : String(error),
    })
    return "failed"
  }
}
