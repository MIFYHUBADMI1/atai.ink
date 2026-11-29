export type VerifyEmailStatus = "ready" | "verifying" | "success" | "error" | "missing"

/**
 * A verification link opens in a `ready` state and waits for an explicit
 * click. Auto-submitting consumed the one-time token whenever an email
 * scanner rendered the page before the founder opened it.
 */
export function initialVerifyEmailStatus(token: string | undefined | null): VerifyEmailStatus {
  return token ? "ready" : "missing"
}
