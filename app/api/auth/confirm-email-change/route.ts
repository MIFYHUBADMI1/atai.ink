import { verificationTokensCol, usersCol } from "@/lib/db/collections"
import { ok, fail, handleRouteError } from "@/lib/api/respond"
import { hashToken } from "@/lib/auth/crypto"
import { markEmailVerified, normalizeEmail } from "@/lib/auth/users"
import { destroyAllSessionsForUser, clearSessionCookie } from "@/lib/auth/session"
import { applySessionCookieHeaders } from "@/lib/auth/session-cookie"
import { sendMail } from "@/lib/email/mailer"
import { emailAddressChangedEmail } from "@/lib/email/templates"
import { AppError } from "@/lib/errors"
import { logger } from "@/lib/logging/logger"
import { checkAuthRequest } from "@/lib/auth/request-limit"
import { readAuthBody } from "@/lib/api/request-body"

/**
 * Confirms an email change by consuming the verification token sent to the
 * new email address. The token is single-use and expires in 1 hour.
 */
export async function POST(req: Request) {
  try {
    await checkAuthRequest(req, "confirm_email_change")
    const body = await readAuthBody(req)
    const token = typeof body.token === "string" ? body.token : ""
    if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return fail("VERIFICATION_INVALID", "Invalid or expired link.", 400)

    const tokenCol = await verificationTokensCol()
    const tokenHash = hashToken(token)
    const record = await tokenCol.findOneAndUpdate(
      { tokenHash, purpose: "email_change", usedAt: { $exists: false }, expiresAt: { $gt: new Date() } },
      { $set: { usedAt: Date.now() } },
      { returnDocument: "after" },
    )

    if (!record) {
      throw new AppError("VERIFICATION_INVALID")
    }

    const metadata = (record as { metadata?: { newEmail?: string; oldEmail?: string } }).metadata
    const newEmail = metadata?.newEmail
    if (!newEmail) {
      logger.error("email.confirm_change", "Token missing newEmail metadata", { userId: record.userId })
      return fail("VERIFICATION_INVALID", "Invalid verification token.", 400)
    }
    const normalizedNew = normalizeEmail(newEmail)

    const users = await usersCol()
    const current = await users.findOne({ id: record.userId, deletedAt: { $exists: false } })
    if (!current) throw new AppError("VERIFICATION_INVALID")
    const oldEmail = metadata?.oldEmail ?? current.email

    // Check the new email isn't already taken (race condition guard)
    const conflict = await users.findOne({
      email: normalizedNew,
      id: { $ne: record.userId },
      deletedAt: { $exists: false },
    })
    if (conflict) {
      return fail("VALIDATION", "This email address has been taken by another account since the request was made.", 422)
    }

    await users.updateOne(
      { id: record.userId },
      { $set: { email: normalizedNew, updatedAt: Date.now() } },
    )
    // Proving control of the new address is a verification. markEmailVerified
    // also grants the welcome bonus if this account never received it.
    await markEmailVerified(record.userId)

    // A change of address invalidates every existing session — a stolen
    // session must not survive the recovery step.
    await destroyAllSessionsForUser(record.userId)
    const cookieHeaders = await clearSessionCookie()

    const now = Date.now()
    await tokenCol.updateMany(
      { userId: record.userId, purpose: "email_change", usedAt: { $exists: false } },
      { $set: { usedAt: now } },
    )

    // Security notice to the OLD address: the only party who might not know.
    if (oldEmail && oldEmail !== normalizedNew) {
      try {
        const notice = emailAddressChangedEmail(current.name, oldEmail, normalizedNew)
        await sendMail({ to: oldEmail, ...notice })
      } catch (error) {
        logger.error("email.confirm_change", "security notice failed", {
          userId: record.userId,
          error: error instanceof Error ? error.message : String(error),
        })
      }
    }

    logger.info("email.change_confirmed", "Email changed successfully", {
      userId: record.userId,
      newEmail: normalizedNew,
    })

    return applySessionCookieHeaders(ok({
      message: "Email updated. For security, you've been signed out — sign in again with your new address.",
      signedOut: true,
    }), cookieHeaders)
  } catch (e) {
    return handleRouteError("api.auth.confirm_email_change", e)
  }
}
