import { ObjectId } from "mongodb"
import { requireUser } from "@/lib/auth/session"
import { ok, fail, handleRouteError } from "@/lib/api/respond"
import { usersCol, verificationTokensCol, ensureIndexes } from "@/lib/db/collections"
import { generateToken, hashToken, verifyPassword } from "@/lib/auth/crypto"
import { sendMail } from "@/lib/email/mailer"
import { emailChangeEmail } from "@/lib/email/templates"
import { checkRateLimit } from "@/lib/auth/rate-limit"
import { deviceBucketForRequest, grantEmailChangeResendBudget } from "@/lib/auth/verification-resend-store"
import { getPublicBaseUrl, isSmtpConfigured } from "@/lib/env"
import { normalizeEmail } from "@/lib/auth/users"
import { AppError } from "@/lib/errors"
import { logger } from "@/lib/logging/logger"
import { checkAuthRequest } from "@/lib/auth/request-limit"
import { readAuthBody } from "@/lib/api/request-body"

/** Request an email change — sends a confirmation link to the new email. */
export async function POST(req: Request) {
  try {
    await checkAuthRequest(req, "change_email")
    const user = await requireUser({ allowUnverified: true })
    const body = await readAuthBody(req)

    if (!body.newEmail || typeof body.newEmail !== "string") {
      return fail("VALIDATION", "Please provide a new email address.", 422)
    }

    const newEmail = normalizeEmail(body.newEmail)

    // Basic email format check
    if (newEmail.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail)) {
      return fail("VALIDATION", "Please enter a valid email address.", 422)
    }

    // Can't change to the same email
    if (newEmail === user.email) {
      return fail("VALIDATION", "This is already your current email address.", 422)
    }

    // Re-authenticate password accounts. Without this, a stolen session could
    // swap the address to an attacker's inbox and then reset the password.
    if (user.authProvider === "password" && user.passwordHash) {
      const currentPassword = typeof body.currentPassword === "string" ? body.currentPassword : ""
      if (!currentPassword) {
        return fail("VALIDATION", "Enter your current password to change your email address.", 422)
      }
      if (!(await verifyPassword(currentPassword, user.passwordHash))) {
        return fail("VALIDATION", "Current password is incorrect.", 422)
      }
    }

    // Check if the new email is already taken by another user
    const col = await usersCol()
    const existing = await col.findOne({
      email: newEmail,
      id: { $ne: user.id },
      deletedAt: { $exists: false },
    })
    if (existing) {
      return fail("VALIDATION", "This email address is already associated with another account.", 422)
    }

    // Rate limit: a 3-minute cooldown and at most 3 requests per 24 hours.
    await checkRateLimit({
      action: "change_email_cooldown",
      identifier: user.id,
      limit: 1,
      windowMs: 3 * 60 * 1000,
      errorCode: "RATE_LIMITED",
      message: "Please wait a few minutes before requesting another email change.",
    })
    await checkRateLimit({
      action: "change_email",
      identifier: user.id,
      limit: 3,
      windowMs: 24 * 60 * 60 * 1000,
      errorCode: "RATE_LIMITED",
      message: "You've requested too many email changes today. Try again in 24 hours.",
    })

    // Issue a confirmation token
    await ensureIndexes()
    const tokenCol = await verificationTokensCol()
    const token = generateToken()
    const now = Date.now()

    // Remove any previous pending email change tokens
    await tokenCol.deleteMany({ userId: user.id, purpose: "email_change" })

    await tokenCol.insertOne({
      _id: new ObjectId(),
      userId: user.id,
      purpose: "email_change",
      tokenHash: hashToken(token),
      metadata: { newEmail, oldEmail: user.email },
      createdAt: now,
      expiresAt: new Date(now + 60 * 60 * 1000), // 1 hour
    })

    // Correcting an unverified address keeps the resend usage and earns at
    // most two extra attempts; it must never reset the counter to 3.
    if (!user.emailVerified) {
      try {
        await grantEmailChangeResendBudget({
          userId: user.id,
          email: newEmail,
          device: deviceBucketForRequest(req),
        })
      } catch (e) {
        logger.error("email.change_email", "could not carry resend budget", {
          userId: user.id,
          error: e instanceof Error ? e.message : String(e),
        })
      }
    }

    if (!isSmtpConfigured()) {
      logger.warn("email.change_email_skipped", "SMTP not configured", { userId: user.id })
      return ok({ sent: false, reason: "unconfigured" })
    }

    const confirmUrl = `${getPublicBaseUrl()}/confirm-email-change?token=${token}`
    const { subject, html, text } = emailChangeEmail(user.name, newEmail, confirmUrl)

    try {
      await sendMail({ to: newEmail, subject, html, text })
      return ok({ sent: true })
    } catch (e) {
      if (e instanceof AppError) {
        return fail("EMAIL_UNAVAILABLE", "Failed to send confirmation email. Please try again.", 503)
      }
      throw e
    }
  } catch (e) {
    return handleRouteError("api.auth.change_email", e)
  }
}
