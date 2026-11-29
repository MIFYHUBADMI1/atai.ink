import { AppError } from "@/lib/errors"
import type { UserDoc } from "@/lib/types/db"

/**
 * The account-verification invariant in one place.
 *
 * `requireUser()` applies this by default, so an unverified password account
 * cannot call an internal API until it has proved its address. The handful of
 * routes that must work before verification (session bootstrap, resend,
 * change-email, change-password, account deletion) opt out explicitly.
 */
export function assertEmailVerified(user: Pick<UserDoc, "emailVerified">): void {
  if (!user.emailVerified) throw new AppError("EMAIL_NOT_VERIFIED")
}
