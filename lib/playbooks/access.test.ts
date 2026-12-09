import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  authorizePlaybooks: vi.fn(),
}))

vi.mock("server-only", () => ({}))
vi.mock("@/lib/billing/entitlements/require", () => ({
  authorizePlaybooks: mocks.authorizePlaybooks,
  entitlementDenial: (check: { allowed?: boolean; code?: string; reason?: string } | null) =>
    check && check.allowed
      ? null
      : { code: check?.code ?? "ENTITLEMENT_DENIED", message: check?.reason ?? "Your plan does not include this operation." },
}))
vi.mock("@/lib/logging/logger", () => ({ logger: { warn: vi.fn(), error: vi.fn() } }))

import { playbookAccessForUser, playbookAccessFromCheck } from "./access"

beforeEach(() => {
  vi.clearAllMocks()
})

describe("playbook access", () => {
  it("shows the preview to a signed-out visitor without reading a plan", async () => {
    await expect(playbookAccessForUser(null)).resolves.toEqual({ full: false, signedIn: false })
    expect(mocks.authorizePlaybooks).not.toHaveBeenCalled()
  })

  it("opens the full library when the plan includes playbooks", async () => {
    mocks.authorizePlaybooks.mockResolvedValue({ allowed: true })
    await expect(playbookAccessForUser("u1")).resolves.toEqual({ full: true, signedIn: true })
  })

  it("keeps the preview with the server's reason when the plan does not include them", async () => {
    mocks.authorizePlaybooks.mockResolvedValue({ allowed: false, code: "PLAYBOOKS_UNAVAILABLE", reason: "Founder playbooks require Growth or higher." })
    await expect(playbookAccessForUser("u1")).resolves.toEqual({
      full: false,
      signedIn: true,
      reason: "Founder playbooks require Growth or higher.",
    })
  })

  it("fails soft to the preview when the plan read throws", async () => {
    mocks.authorizePlaybooks.mockRejectedValue(new Error("db down"))
    await expect(playbookAccessForUser("u1")).resolves.toMatchObject({
      full: false,
      signedIn: true,
    })
  })

  it("maps an allowed check directly", () => {
    expect(playbookAccessFromCheck({ allowed: true } as never)).toEqual({ full: true, signedIn: true })
  })
})
