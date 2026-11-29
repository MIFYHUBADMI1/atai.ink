import { formatResendDuration } from "@/lib/auth/verification-resend"

/**
 * The settings page is a Client Component, so this module must stay free of
 * database and node:crypto imports. The policy lives in
 * `lib/auth/email-change-limit.ts`; this is only the display projection.
 */

export interface EmailChangeState {
  canRequest: boolean
  reason: "ready" | "cooldown" | "limit"
  used: number
  allowed: number
  remaining: number
  /** Absolute time the next request is allowed, when known. */
  nextRequestAt: number | null
  retryAfterSeconds: number
  message: string
}

export interface EmailChangeUiState {
  enabled: boolean
  label: string
  detail: string
  tone: "default" | "warning" | "locked"
}

/**
 * The settings page's button copy. A null state means "not loaded yet" and
 * keeps the button usable; the API enforces the same policy.
 */
export function emailChangeUiState(
  state: EmailChangeState | null,
  now: number,
): EmailChangeUiState {
  if (!state) {
    return { enabled: true, label: "Change email", detail: "", tone: "default" }
  }

  const waitSeconds =
    state.nextRequestAt !== null
      ? Math.max(0, Math.ceil((state.nextRequestAt - now) / 1000))
      : state.retryAfterSeconds

  if (state.reason === "limit") {
    if (waitSeconds > 0) {
      return {
        enabled: false,
        label: `Email changes locked · ${formatResendDuration(waitSeconds * 1000)}`,
        detail: state.message,
        tone: "locked",
      }
    }
    return {
      enabled: true,
      label: "Change email",
      detail: "You can try again now. The server will confirm the latest limit.",
      tone: "warning",
    }
  }

  if (state.reason === "cooldown" && waitSeconds > 0) {
    return {
      enabled: false,
      label: `Change email in ${formatResendDuration(waitSeconds * 1000)}`,
      detail: state.message,
      tone: "default",
    }
  }

  if (state.canRequest) {
    return {
      enabled: true,
      label: "Change email",
      detail: state.message,
      tone: state.remaining === 1 ? "warning" : "default",
    }
  }

  return {
    enabled: true,
    label: "Change email",
    detail: "You can try again now. The server will confirm the latest limit.",
    tone: "warning",
  }
}
