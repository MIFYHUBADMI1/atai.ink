import { ObjectId } from "mongodb"
import { requireUser } from "@/lib/auth/session"
import { ok, fail, handleRouteError } from "@/lib/api/respond"
import { usersCol, verificationTokensCol, ensureIndexes } from "@/lib/db/collections"
import { generateToken, hashToken, verifyPassword } from "@/lib/auth/crypto"
import { sendMail } from "@/lib/email/mailer"
import { emailChangeEmail } from "@/lib/email/templates"
import { deviceBucketForRequest, grantEmailChangeResendBudget } from "@/lib/auth/verification-resend-store"
import {
  consumeEmailChangeRequest,
  getEmailChangeState,
} from "@/lib/auth/email-change-limit"
import type { EmailChangeState } from "@/lib/settings/email-change-ui"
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
    const user = await requireUser({ allowUnverified: true, allowPlanless: true })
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

    const device = deviceBucketForRequest(req)
    const identity = { userId: user.id, email: newEmail, device }

    if (!isSmtpConfigured()) {
      logger.warn("email.change_email_skipped", "SMTP not configured", { userId: user.id })
      return ok(
        { sent: false, reason: "unconfigured", change: await getEmailChangeState(identity) },
        { headers: { "Cache-Control": "no-store" } },
      )
    }

    // A 3-minute cooldown, and at most 3 sends per 24 hours per account,
    // recipient address and browser. A refused request is a real 429 with the
    // reason, remaining count and Retry-After, not a silent no-op.
    const consumed = await consumeEmailChangeRequest(identity)
    if (!consumed.ok) {
      const headers = new Headers({
        "Retry-After": String(consumed.state.retryAfterSeconds),
        "Cache-Control": "no-store",
      })
      return fail("RATE_LIMITED", consumed.state.message, 429, headers, {
        reason: consumed.state.reason,
        remaining: consumed.state.remaining,
        allowed: consumed.state.allowed,
        retryAfterSeconds: consumed.state.retryAfterSeconds,
        nextRequestAt: consumed.state.nextRequestAt,
      })
    }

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

    const confirmUrl = `${getPublicBaseUrl()}/confirm-email-change?token=${token}`
    const { subject, html, text } = emailChangeEmail(user.name, newEmail, confirmUrl)

    try {
      await sendMail({ to: newEmail, subject, html, text })
    } catch (e) {
      if (e instanceof AppError) {
        return fail("EMAIL_UNAVAILABLE", "Failed to send confirmation email. Please try again.", 503)
      }
      throw e
    }

    // Correcting an unverified address keeps the resend usage and earns at
    // most two extra attempts; it must never reset the counter to 3.
    if (!user.emailVerified) {
      try {
        await grantEmailChangeResendBudget({ userId: user.id, email: newEmail, device })
      } catch (e) {
        logger.error("email.change_email", "could not carry resend budget", {
          userId: user.id,
          error: e instanceof Error ? e.message : String(e),
        })
      }
    }

    return ok({ sent: true, change: consumed.state }, { headers: { "Cache-Control": "no-store" } })
  } catch (e) {
    return handleRouteError("api.auth.change_email", e)
  }
}

/** Read-only change-email budget for the settings dialog. It never consumes an
 * attempt and accepts an optional `?email=` so the recipient cap can be shown
 * before the founder submits. */
export async function GET(req: Request) {
  try {
    await checkAuthRequest(req, "change_email_state")
    const user = await requireUser({ allowUnverified: true, allowPlanless: true })
    const emailParam = new URL(req.url).searchParams.get("email")
    const email = emailParam ? normalizeEmail(emailParam) : null
    const state: EmailChangeState = await getEmailChangeState({
      userId: user.id,
      email,
      device: deviceBucketForRequest(req),
    })
    return ok({ change: state }, { headers: { "Cache-Control": "no-store" } })
  } catch (e) {
    return handleRouteError("api.auth.change_email_state", e)
  }
}
