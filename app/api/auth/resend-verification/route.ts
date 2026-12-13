import { requireUser } from "@/lib/auth/session"
import { ok, fail, handleRouteError } from "@/lib/api/respond"
import { issueAndSendVerificationEmail } from "@/lib/auth/verification"
import {
  consumeVerificationResend,
  deviceBucketForRequest,
  getVerificationResendState,
  type VerificationResendIdentity,
} from "@/lib/auth/verification-resend-store"
import type { VerificationResendState } from "@/lib/auth/verification-resend"
import { logger } from "@/lib/logging/logger"
import { checkAuthRequest } from "@/lib/auth/request-limit"

function identityFor(req: Request, userId: string, email: string): VerificationResendIdentity {
  return { userId, email, device: deviceBucketForRequest(req) }
}

function refusal(state: VerificationResendState, headers?: Headers) {
  const responseHeaders = new Headers(headers)
  responseHeaders.set("Retry-After", String(state.retryAfterSeconds))
  responseHeaders.set("Cache-Control", "no-store")
  return fail("VERIFICATION_RATE_LIMITED", state.message, 429, responseHeaders, {
    reason: state.reason,
    remaining: state.remaining,
    allowed: state.allowed,
    retryAfterSeconds: state.retryAfterSeconds,
    lockedUntil: state.lockedUntil,
    nextResendAt: state.nextResendAt,
  })
}

/** Read-only state for the verification gate: cooldown, remaining attempts and
 * any 24-hour lock. A GET never consumes an attempt. */
export async function GET(req: Request) {
  try {
    const user = await requireUser({ allowUnverified: true, allowPlanless: true })
    const state = await getVerificationResendState(identityFor(req, user.id, user.email))
    return ok({ resend: state }, { headers: { "Cache-Control": "no-store" } })
  } catch (e) {
    return handleRouteError("api.auth.resend_verification_state", e)
  }
}

/**
 * Resend the verification email for the signed-in user (spec section 5).
 * The policy is 3 minutes between sends and at most 3 resends per 24 hours,
 * tracked by account, address and device. The fourth attempt locks all three
 * for 24 hours. Each call sends a real email, so the attempt is consumed before
 * delivery; a failed send still used the attempt.
 */
export async function POST(req: Request) {
  try {
    await checkAuthRequest(req, "resend_verification")
    const user = await requireUser({ allowUnverified: true, allowPlanless: true })
    logger.info("api.auth.resend_verification", "requested", { userId: user.id })
    if (user.emailVerified) {
      return ok({ alreadyVerified: true })
    }

    const identity = identityFor(req, user.id, user.email)
    const consumed = await consumeVerificationResend(identity)
    if (!consumed.ok) {
      logger.info("api.auth.resend_verification", "refused", {
        userId: user.id,
        reason: consumed.state.reason,
        remaining: consumed.state.remaining,
      })
      return refusal(consumed.state)
    }

    const result = await issueAndSendVerificationEmail(user.id, user.email, user.name)
    if (result.sent) {
      logger.info("api.auth.resend_verification", "email sent", { userId: user.id })
    } else {
      logger.warn("api.auth.resend_verification", "email not delivered", {
        userId: user.id,
        reason: result.reason,
      })
    }
    return ok({ ...result, resend: consumed.state }, { headers: { "Cache-Control": "no-store" } })
  } catch (e) {
    return handleRouteError("api.auth.resend_verification", e)
  }
}
