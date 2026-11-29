import { describe, expect, it } from "vitest"

import { changeEmailFormError } from "@/lib/settings/change-email"

const base = {
  newEmail: "new@example.com",
  currentEmail: "old@example.com",
  needsPassword: true,
  currentPassword: "correct horse battery staple",
}

describe("changeEmailFormError", () => {
  it("accepts a valid form", () => {
    expect(changeEmailFormError(base)).toBeNull()
  })

  it("requires the current password for a password account", () => {
    expect(changeEmailFormError({ ...base, currentPassword: "" })).toBe(
      "Enter your current password to change your email address.",
    )
  })

  it("does not ask a social account for a password", () => {
    expect(changeEmailFormError({ ...base, needsPassword: false, currentPassword: "" })).toBeNull()
  })

  it("rejects an empty or malformed address", () => {
    expect(changeEmailFormError({ ...base, newEmail: "  " })).toBe("Enter the new email address.")
    expect(changeEmailFormError({ ...base, newEmail: "not-an-email" })).toBe("Enter a valid email address.")
  })

  it("rejects the address already on the account, regardless of case", () => {
    expect(changeEmailFormError({ ...base, newEmail: "OLD@Example.com" })).toBe(
      "This is already your current email address.",
    )
  })
})
