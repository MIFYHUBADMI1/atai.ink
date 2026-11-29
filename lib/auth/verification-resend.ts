/**
 * Verification-resend policy, kept pure so the store, the API and the gate
 * all agree on the numbers. The store lives in
 * `lib/auth/verification-resend-store.ts`; this module must stay free of
 * database imports so a Client Component can format the countdown.
 */

export const VERIFICATION_RESEND_COOLDOWN_MS = 3 * 60_000
export const VERIFICATION_RESEND_WINDOW_MS = 24 * 60 * 60_000
export const VERIFICATION_RESEND_BASE_LIMIT = 3
/** A corrected address earns at most two extra attempts in the same window. */
export const VERIFICATION_RESEND_EXTRA_ATTEMPTS = 2
/** No route through this policy may ever allow more than five in 24 hours. */
export const VERIFICATION_RESEND_HARD_CEILING = 5
export const VERIFICATION_RESEND_LOCK_MS = 24 * 60 * 60_000

export type VerificationResendReason = "ready" | "cooldown" | "limit" | "locked"

export interface VerificationResendBucket {
  count: number
  windowStart: number
  extraGranted?: number
}

export interface VerificationResendInput {
  account: VerificationResendBucket
  email: VerificationResendBucket
  device: VerificationResendBucket
  /** The last send that started the cooldown, in epoch ms. */
  lastSentAt?: number | null
  /** A stored 24-hour lock, in epoch ms. */
  lockedUntil?: number | null
}

export interface VerificationResendState {
  canResend: boolean
  reason: VerificationResendReason
  used: number
  allowed: number
  remaining: number
  lastSentAt: number | null
  nextResendAt: number | null
  lockedUntil: number | null
  retryAfterSeconds: number
  message: string
}

export function allowedFor(bucket: VerificationResendBucket | undefined): number {
  const extra = Math.max(0, bucket?.extraGranted ?? 0)
  return Math.min(
    VERIFICATION_RESEND_BASE_LIMIT + Math.min(extra, VERIFICATION_RESEND_EXTRA_ATTEMPTS),
    VERIFICATION_RESEND_HARD_CEILING,
  )
}

export function formatResendDuration(ms: number): string {
  const seconds = Math.max(0, Math.ceil(ms / 1000))
  if (seconds < 60) return `${seconds}s`
  const minutes = Math.floor(seconds / 60)
  const rest = seconds % 60
  if (minutes < 60) return `${minutes}:${String(rest).padStart(2, "0")}`
  const hours = Math.floor(minutes / 60)
  return `${hours}h ${String(minutes % 60).padStart(2, "0")}m`
}

function plural(count: number): string {
  return count === 1 ? "resend" : "resends"
}

/**
 * Combines the three budgets into one answer. The strictest bucket wins:
 * an account that still has room cannot bypass a device that does not.
 */
export function computeVerificationResendState(
  input: VerificationResendInput,
  now: number,
): VerificationResendState {
  const accountAllowed = allowedFor(input.account)
  const emailAllowed = allowedFor(input.email)
  const deviceAllowed = VERIFICATION_RESEND_BASE_LIMIT
  const allowed = Math.min(accountAllowed, emailAllowed, deviceAllowed)

  const accountRemaining = accountAllowed - input.account.count
  const emailRemaining = emailAllowed - input.email.count
  const deviceRemaining = deviceAllowed - input.device.count
  const remaining = Math.max(0, Math.min(accountRemaining, emailRemaining, deviceRemaining))
  const used = Math.max(input.account.count, input.email.count, input.device.count)
  const lastSentAt = input.lastSentAt ?? null

  const storedLock = input.lockedUntil && input.lockedUntil > now ? input.lockedUntil : null
  if (storedLock) {
    return {
      canResend: false,
      reason: "locked",
      used,
      allowed,
      remaining: 0,
      lastSentAt,
      nextResendAt: null,
      lockedUntil: storedLock,
      retryAfterSeconds: Math.max(1, Math.ceil((storedLock - now) / 1000)),
      message: `Verification resends are locked for 24 hours. Try again after ${new Date(storedLock).toLocaleString()}.`,
    }
  }

  if (remaining <= 0) {
    const lockedUntil = now + VERIFICATION_RESEND_LOCK_MS
    return {
      canResend: false,
      reason: "limit",
      used,
      allowed,
      remaining: 0,
      lastSentAt,
      nextResendAt: null,
      lockedUntil,
      retryAfterSeconds: Math.max(1, Math.ceil(VERIFICATION_RESEND_LOCK_MS / 1000)),
      message: `You've used all ${allowed} resends for the next 24 hours. Resends are now locked for 24 hours.`,
    }
  }

  const nextResendAt = lastSentAt ? lastSentAt + VERIFICATION_RESEND_COOLDOWN_MS : null
  if (nextResendAt && nextResendAt > now) {
    return {
      canResend: false,
      reason: "cooldown",
      used,
      allowed,
      remaining,
      lastSentAt,
      nextResendAt,
      lockedUntil: null,
      retryAfterSeconds: Math.max(1, Math.ceil((nextResendAt - now) / 1000)),
      message: `You can resend in ${formatResendDuration(nextResendAt - now)}.`,
    }
  }

  const warning =
    remaining === 1
      ? ` This is your last ${plural(remaining)} for 24 hours — using it locks resends for 24 hours.`
      : ""
  return {
    canResend: true,
    reason: "ready",
    used,
    allowed,
    remaining,
    lastSentAt,
    nextResendAt,
    lockedUntil: null,
    retryAfterSeconds: 0,
    message: `You have ${remaining} ${plural(remaining)} left today.${warning}`,
  }
}

export interface ResendUiState {
  disabled: boolean
  label: string
  detail: string
  tone: "default" | "warning" | "locked"
}

/** The gate's button copy. A null state means "not loaded yet" and keeps the
 * button usable; the API enforces the same policy regardless. */
export function resendUiState(state: VerificationResendState | null, now: number): ResendUiState {
  if (!state) {
    return { disabled: false, label: "Resend verification email", detail: "", tone: "default" }
  }

  // Use the absolute deadline so the button re-enables when the stored state
  // is stale, without waiting for another server round-trip.
  const lockSeconds = state.lockedUntil
    ? Math.max(0, Math.ceil((state.lockedUntil - now) / 1000))
    : 0
  const cooldownSeconds = state.nextResendAt
    ? Math.max(0, Math.ceil((state.nextResendAt - now) / 1000))
    : state.reason === "cooldown"
      ? Math.max(0, state.retryAfterSeconds)
      : 0

  if (lockSeconds > 0) {
    return {
      disabled: true,
      label: `Resends locked · ${formatResendDuration(lockSeconds * 1000)}`,
      detail: state.message,
      tone: "locked",
    }
  }
  if (state.reason === "cooldown" && cooldownSeconds > 0) {
    return {
      disabled: true,
      label: `Resend in ${formatResendDuration(cooldownSeconds * 1000)}`,
      detail: state.message,
      tone: "default",
    }
  }
  if (state.canResend) {
    return {
      disabled: false,
      label: "Resend verification email",
      detail: state.message,
      tone: state.remaining === 1 ? "warning" : "default",
    }
  }

  // A stored cooldown or lock ended while this page stayed open. Let the
  // founder try; the server is the authority and returns the fresh state.
  return {
    disabled: false,
    label: "Resend verification email",
    detail: "You can try again now. The server will confirm the latest limit.",
    tone: "warning",
  }
}
