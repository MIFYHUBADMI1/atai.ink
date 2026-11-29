import { describe, expect, it, vi } from "vitest"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"

import { ChangeEmailDialogView, type ChangeEmailDialogViewProps } from "./change-email-dialog-view"

const noop = () => {}

function props(overrides: Partial<ChangeEmailDialogViewProps> = {}): ChangeEmailDialogViewProps {
  return {
    currentEmail: "old@example.com",
    providerLabel: "email and password",
    needsPassword: true,
    newEmail: "",
    currentPassword: "",
    busy: false,
    error: null,
    limit: null,
    onNewEmail: noop,
    onCurrentPassword: noop,
    onSubmit: vi.fn(),
    onCancel: noop,
    ...overrides,
  }
}

function render(overrides: Partial<ChangeEmailDialogViewProps> = {}) {
  return renderToStaticMarkup(createElement(ChangeEmailDialogView, props(overrides)))
}

describe("ChangeEmailDialogView", () => {
  it("asks a password account for its current password", () => {
    const html = render()

    expect(html).toContain("Change your email address")
    expect(html).toContain("Current address")
    expect(html).toContain("old@example.com")
    expect(html).toContain('id="change-email-new"')
    expect(html).toContain('id="change-email-password"')
    expect(html).toContain("stolen session")
  })

  it("does not ask a social account for a password", () => {
    const html = render({ needsPassword: false, providerLabel: "GitHub" })

    expect(html).toContain('id="change-email-new"')
    expect(html).not.toContain('id="change-email-password"')
    expect(html).toContain("You sign in with GitHub")
  })

  it("keeps the submit disabled until the required fields are filled", () => {
    expect(render()).toContain("disabled")
    expect(render({ newEmail: "new@example.com" })).toContain("disabled")
    const complete = render({ newEmail: "new@example.com", currentPassword: "secret" })
    expect(complete).not.toContain('disabled=""')
  })

  it("shows the server error instead of hiding it behind a toast", () => {
    const html = render({
      newEmail: "new@example.com",
      currentPassword: "wrong",
      error: "Current password is incorrect.",
    })

    expect(html).toContain('role="alert"')
    expect(html).toContain("Current password is incorrect.")
  })

  it("shows the sending state", () => {
    const html = render({ newEmail: "new@example.com", currentPassword: "secret", busy: true })
    expect(html).toContain("Sending…")
  })

  it("keeps the submit disabled and explains a cooldown or cap", () => {
    const html = render({
      newEmail: "new@example.com",
      currentPassword: "secret",
      limit: {
        enabled: false,
        label: "Change email in 2:30",
        detail: "You've requested too many email changes today. Try again in 24 hours.",
        tone: "locked",
      },
    })

    expect(html).toContain("Change email in 2:30")
    expect(html).toContain("too many email changes")
    expect(html).toContain('disabled=""')
  })
})
