import { describe, expect, it } from "vitest"

import { initialVerifyEmailStatus } from "./verify-email-status"

describe("initialVerifyEmailStatus", () => {
  it("waits for a click when a token is present", () => {
    expect(initialVerifyEmailStatus("a".repeat(43))).toBe("ready")
  })

  it.each([undefined, null, ""])("reports a missing token for %s", (token) => {
    expect(initialVerifyEmailStatus(token)).toBe("missing")
  })
})
