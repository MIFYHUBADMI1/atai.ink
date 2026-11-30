import { ok, fail, handleRouteError } from "@/lib/api/respond"
import { readAuthBody } from "@/lib/api/request-body"
import { assertPasswordAcceptable } from "@/lib/auth/password-policy"
import { resetPassword } from "@/lib/auth/password-reset"
import { clearSessionCookie } from "@/lib/auth/session"
import { applySessionCookieHeaders } from "@/lib/auth/session-cookie"
import { checkAuthRequest } from "@/lib/auth/request-limit"
import { AppError } from "@/lib/errors"
import { logger } from "@/lib/logging/logger"

export async function POST(req: Request) {
  try {
    await checkAuthRequest(req, "password_reset_submit")
    const body = await readAuthBody(req)
    const token = typeof body.token === "string" ? body.token : ""
    const password = typeof body.password === "string" ? body.password : ""
    if (!token || !password) return fail("VALIDATION", "Please open your reset link and choose a new password.", 422)
    if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return fail("VERIFICATION_INVALID", "This reset link is invalid.", 400)
    await assertPasswordAcceptable(password)
    await resetPassword(token, password)
    const cookieHeaders = await clearSessionCookie()
    return applySessionCookieHeaders(ok({ reset: true }, { headers: { "Cache-Control": "no-store" } }), cookieHeaders)
  } catch (error) {
    if (error instanceof AppError) return handleRouteError("api.auth.reset_password", error)
    logger.error("api.auth.reset_password", "Password reset could not complete.")
    return fail("DATABASE_UNAVAILABLE", "We couldn't complete the reset. Please try again shortly.", 503)
  }
}
