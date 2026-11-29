import { describe, expect, it, vi } from "vitest"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"

import {
  EmailVerificationGateView,
  type EmailVerificationGateViewProps,
} from "./email-verification-gate-view"
import { computeVerificationResendState } from "@/lib/auth/verification-resend"

const noop = () => {}

function props(overrides: Partial<EmailVerificationGateViewProps> = {}): EmailVerificationGateViewProps {
  return {
    email: "ada@example.com",
    provider: "password",
    sending: false,
    checking: false,
    resend: null,
    now: 0,
    feedback: null,
    changeOpen: false,
    changeBusy: false,
    newEmail: "",
    currentPassword: "",
    needsPassword: true,
    onResend: noop,
    onCheck: noop,
    onToggleChange: noop,
    onNewEmail: noop,
    onCurrentPassword: noop,
    onChangeEmail: vi.fn(),
    onSignOut: noop,
    ...overrides,
  }
}

function render(overrides: Partial<EmailVerificationGateViewProps> = {}) {
  return renderToStaticMarkup(createElement(EmailVerificationGateView, props(overrides)))
}

describe("EmailVerificationGateView", () => {
  it("names the address and gives every way out of the lock", () => {
    const html = render()

    expect(html).toContain("Verify your email to continue")
    expect(html).toContain("ada@example.com")
    expect(html).toContain("Resend verification email")
    expect(html).toContain("Check again")
    expect(html).toContain("Wrong address? Change your email")
    expect(html).toContain("Wrong account? Sign out")
    expect(html).toContain("Click the verification link inside it.")
  })

  it("shows the result of the last action", () => {
    const html = render({
      feedback: { kind: "error", message: "Email delivery isn't configured on this deployment yet." },
    })

    expect(html).toContain("Email delivery isn")
  })

  it("asks for the current password when changing a password account's address", () => {
    const html = render({ changeOpen: true, needsPassword: true })

    expect(html).toContain('id="gate-new-email"')
    expect(html).toContain('id="gate-current-password"')
    expect(html).toContain("Send confirmation link")
  })

  it("does not ask a social account for a password", () => {
    const html = render({ changeOpen: true, provider: "github", needsPassword: false })

    expect(html).toContain('id="gate-new-email"')
    expect(html).not.toContain('id="gate-current-password"')
    expect(html).toContain("You signed in with GitHub")
  })

  it("shows the remaining resends and disables the button during cooldown", () => {
    const now = 1_700_000_000_000
    const resend = computeVerificationResendState(
      {
        account: { count: 1, windowStart: now - 1_000 },
        email: { count: 1, windowStart: now - 1_000 },
        device: { count: 1, windowStart: now - 1_000 },
        lastSentAt: now - 90_000,
      },
      now,
    )

    const html = render({ resend, now })

    expect(html).toContain("Resend in 1:30")
    expect(html).toContain("You can resend in")
  })

  it("shows the 24-hour lockout", () => {
    const now = 1_700_000_000_000
    const resend = computeVerificationResendState(
      {
        account: { count: 3, windowStart: now - 1_000 },
        email: { count: 3, windowStart: now - 1_000 },
        device: { count: 3, windowStart: now - 1_000 },
      },
      now,
    )

    const html = render({ resend, now })

    expect(html).toContain("Resends locked")
    expect(html).toContain("used all 3 resends")
  })
})
