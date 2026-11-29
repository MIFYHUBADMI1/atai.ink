import { describe, expect, it } from "vitest"

import {
  computeVerificationResendState,
  formatResendDuration,
  resendUiState,
  VERIFICATION_RESEND_COOLDOWN_MS,
  VERIFICATION_RESEND_LOCK_MS,
  VERIFICATION_RESEND_WINDOW_MS,
} from "@/lib/auth/verification-resend"

const NOW = 1_700_000_000_000

function bucket(count = 0, extraGranted = 0) {
  return { count, windowStart: NOW - 1_000, extraGranted }
}

describe("computeVerificationResendState", () => {
  it("starts at 3 resends and is ready", () => {
    const state = computeVerificationResendState(
      { account: bucket(), email: bucket(), device: bucket() },
      NOW,
    )
    expect(state).toMatchObject({ canResend: true, reason: "ready", remaining: 3, allowed: 3, used: 0 })
    expect(state.message).toContain("3 resends left")
  })

  it("blocks the next send during the 3-minute cooldown", () => {
    const lastSentAt = NOW - 60_000
    const state = computeVerificationResendState(
      { account: bucket(1), email: bucket(1), device: bucket(1), lastSentAt },
      NOW,
    )
    expect(state).toMatchObject({ canResend: false, reason: "cooldown", remaining: 2 })
    expect(state.retryAfterSeconds).toBe(120)
    expect(state.nextResendAt).toBe(lastSentAt + VERIFICATION_RESEND_COOLDOWN_MS)
  })

  it("allows the next send once the cooldown has passed", () => {
    const state = computeVerificationResendState(
      {
        account: bucket(1),
        email: bucket(1),
        device: bucket(1),
        lastSentAt: NOW - VERIFICATION_RESEND_COOLDOWN_MS,
      },
      NOW,
    )
    expect(state.canResend).toBe(true)
    expect(state.remaining).toBe(2)
  })

  it("carries usage after an email change and grants at most two extra", () => {
    const state = computeVerificationResendState(
      { account: bucket(2, 2), email: bucket(2, 2), device: bucket(2) },
      NOW,
    )
    expect(state.allowed).toBe(3)
    expect(state.remaining).toBe(1)
    expect(state.used).toBe(2)
  })

  it("never exceeds the hard ceiling even with extra grants", () => {
    const state = computeVerificationResendState(
      { account: bucket(0, 9), email: bucket(0, 9), device: bucket(0) },
      NOW,
    )
    expect(state.allowed).toBe(3)
    expect(state.remaining).toBe(3)
  })

  it("lets the strictest bucket win", () => {
    const state = computeVerificationResendState(
      { account: bucket(0), email: bucket(2), device: bucket(1) },
      NOW,
    )
    expect(state.remaining).toBe(1)
  })

  it("turns a used-up budget into a 24-hour lock", () => {
    const state = computeVerificationResendState(
      { account: bucket(3), email: bucket(3), device: bucket(3) },
      NOW,
    )
    expect(state).toMatchObject({ canResend: false, reason: "limit", remaining: 0 })
    expect(state.lockedUntil).toBe(NOW + VERIFICATION_RESEND_LOCK_MS)
    expect(state.retryAfterSeconds).toBe(VERIFICATION_RESEND_LOCK_MS / 1000)
  })

  it("remembers a stored 24-hour lock", () => {
    const lockedUntil = NOW + 60 * 60_000
    const state = computeVerificationResendState(
      { account: bucket(), email: bucket(), device: bucket(), lockedUntil },
      NOW,
    )
    expect(state).toMatchObject({ canResend: false, reason: "locked", remaining: 0, lockedUntil })
    expect(state.retryAfterSeconds).toBe(3600)
  })
})

describe("resendUiState", () => {
  it("keeps the button usable until the state arrives", () => {
    expect(resendUiState(null, NOW)).toMatchObject({ disabled: false, label: "Resend verification email" })
  })

  it("shows a countdown during cooldown", () => {
    const state = computeVerificationResendState(
      {
        account: bucket(1),
        email: bucket(1),
        device: bucket(1),
        lastSentAt: NOW - 90_000,
      },
      NOW,
    )
    expect(resendUiState(state, NOW)).toMatchObject({ disabled: true, label: "Resend in 1:30" })
  })

  it("shows the lock and its reason", () => {
    const state = computeVerificationResendState(
      { account: bucket(3), email: bucket(3), device: bucket(3) },
      NOW,
    )
    const ui = resendUiState(state, NOW)
    expect(ui.disabled).toBe(true)
    expect(ui.tone).toBe("locked")
    expect(ui.detail).toContain("locked for 24 hours")
  })

  it("warns when the next send is the last one", () => {
    const state = computeVerificationResendState(
      { account: bucket(2), email: bucket(2), device: bucket(2) },
      NOW,
    )
    const ui = resendUiState(state, NOW)
    expect(ui.disabled).toBe(false)
    expect(ui.tone).toBe("warning")
    expect(ui.detail).toContain("last resend")
  })

  it("re-enables the button when a stored cooldown has expired", () => {
    const state = computeVerificationResendState(
      {
        account: bucket(1),
        email: bucket(1),
        device: bucket(1),
        lastSentAt: NOW - 60_000,
      },
      NOW,
    )
    expect(resendUiState(state, NOW)).toMatchObject({ disabled: true, label: "Resend in 2:00" })

    const later = NOW + 5 * 60_000
    expect(resendUiState(state, later)).toMatchObject({
      disabled: false,
      label: "Resend verification email",
    })
  })

  it("re-enables the button when a stored lock has expired", () => {
    const state = computeVerificationResendState(
      { account: bucket(3), email: bucket(3), device: bucket(3) },
      NOW,
    )
    expect(resendUiState(state, NOW).disabled).toBe(true)

    const later = NOW + VERIFICATION_RESEND_LOCK_MS + 1
    expect(resendUiState(state, later)).toMatchObject({
      disabled: false,
      label: "Resend verification email",
    })
  })
})

describe("formatResendDuration", () => {
  it.each([
    [30_000, "30s"],
    [90_000, "1:30"],
    [3 * 60_000, "3:00"],
    [60 * 60_000, "1h 00m"],
    [VERIFICATION_RESEND_WINDOW_MS, "24h 00m"],
  ])("formats %i ms as %s", (ms, expected) => {
    expect(formatResendDuration(ms)).toBe(expected)
  })
})
