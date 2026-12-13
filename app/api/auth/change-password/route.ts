import { requireUser } from "@/lib/auth/session"
import { ok, fail, handleRouteError } from "@/lib/api/respond"
import { hashPassword, verifyPassword } from "@/lib/auth/crypto"
import { assertPasswordAcceptable } from "@/lib/auth/password-policy"
import { setPasswordHash } from "@/lib/auth/users"
import { createSession, setSessionCookie, destroyAllSessionsForUser } from "@/lib/auth/session"
import { applySessionCookieHeaders } from "@/lib/auth/session-cookie"
import { getMongoClient } from "@/lib/db/mongodb"
import { AppError } from "@/lib/errors"
import { checkRateLimit } from "@/lib/auth/rate-limit"
import { checkAuthRequest } from "@/lib/auth/request-limit"
import { readAuthBody } from "@/lib/api/request-body"

/** Change the authenticated user's password. Requires current password. */
export async function POST(req: Request) {
  try {
    await checkAuthRequest(req, "change_password")
    const user = await requireUser({ allowUnverified: true, allowPlanless: true })
    const body = await readAuthBody(req)

    if (typeof body.currentPassword !== "string" || typeof body.newPassword !== "string" ||
        !body.currentPassword || !body.newPassword || body.currentPassword.length > 1024 || body.newPassword.length > 1024) {
      return fail("VALIDATION", "Please provide your current and new password.", 422)
    }

    // Rate limit: max 5 password changes per hour and per day.
    await checkRateLimit({
      action: "password_change",
      identifier: user.id,
      limit: 5,
      windowMs: 60 * 60 * 1000,
    })
    await checkRateLimit({
      action: "password_change_daily",
      identifier: user.id,
      limit: 5,
      windowMs: 24 * 60 * 60 * 1000,
      message: "You've changed your password too many times today. Try again in 24 hours.",
    })

    // Password-auth users must verify current password
    if (user.authProvider === "password" && user.passwordHash) {
      const valid = await verifyPassword(body.currentPassword, user.passwordHash)
      if (!valid) {
        return fail("VALIDATION", "Current password is incorrect.", 422)
      }
    }

    // Validate new password strength + breach status
    await assertPasswordAcceptable(body.newPassword)

    if (body.currentPassword === body.newPassword) {
      return fail("VALIDATION", "New password must be different from your current password.", 422)
    }

    // Hash before opening the transaction: bcrypt is deliberately slow and
    // must not hold a database transaction open.
    const newHash = await hashPassword(body.newPassword)

    // Password write and session revocation commit together. A failure
    // between them would otherwise leave old sessions alive with the new
    // password already active.
    const client = await getMongoClient()
    const session = client.startSession()
    try {
      await session.withTransaction(async () => {
        const expectedHash = user.authProvider === "password" ? user.passwordHash : undefined
        if (!await setPasswordHash(user.id, newHash, session, expectedHash)) {
          throw new AppError("VALIDATION", "Your password changed in another request. Please try again.", 409)
        }
        await destroyAllSessionsForUser(user.id, session)
      }, { readConcern: { level: "snapshot" }, writeConcern: { w: "majority" }, maxCommitTimeMS: 10_000 })
    } finally {
      await session.endSession()
    }

    // The transaction revoked every session, including this one. Issue a
    // fresh session only after the commit so a rollback cannot leave a
    // usable cookie behind.
    const token = await createSession(user.id)
    const cookieHeaders = await setSessionCookie(token)

    return applySessionCookieHeaders(ok({ message: "Password changed successfully." }), cookieHeaders)
  } catch (e) {
    return handleRouteError("api.auth.change_password", e)
  }
}
