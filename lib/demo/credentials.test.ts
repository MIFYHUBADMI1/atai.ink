import { describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))

import { DEMO_PRIVATE_EMAIL, DEMO_PRIVATE_PASSWORD } from "./credentials"

describe("private demo credentials", () => {
  it("uses a login-shaped email and a password that meets the account policy", () => {
    expect(DEMO_PRIVATE_EMAIL).toMatch(/@/)
    expect(DEMO_PRIVATE_PASSWORD.length).toBeGreaterThanOrEqual(10)
  })
})
