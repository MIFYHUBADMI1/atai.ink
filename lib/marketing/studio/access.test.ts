import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  authorizeMarketingStudio: vi.fn(),
}))

vi.mock("server-only", () => ({}))
vi.mock("@/lib/billing/entitlements/require", () => ({
  authorizeMarketingStudio: mocks.authorizeMarketingStudio,
  entitlementDenial: (check: { allowed?: boolean; code?: string; reason?: string } | null) =>
    check && check.allowed
      ? null
      : { code: check?.code ?? "ENTITLEMENT_DENIED", message: check?.reason ?? "Your plan does not include this operation." },
}))

import { marketingStudioDenial } from "./access"

beforeEach(() => {
  vi.clearAllMocks()
})

describe("marketing studio plan gate", () => {
  it("returns null when the plan includes the studio", async () => {
    mocks.authorizeMarketingStudio.mockResolvedValue({ allowed: true })
    await expect(marketingStudioDenial("u1")).resolves.toBeNull()
  })

  it("returns the plan refusal for the route to send", async () => {
    mocks.authorizeMarketingStudio.mockResolvedValue({
      allowed: false,
      code: "MARKETING_STUDIO_UNAVAILABLE",
      reason: "Marketing Studio requires Premium Starter or higher.",
    })
    await expect(marketingStudioDenial("u1")).resolves.toEqual({
      code: "MARKETING_STUDIO_UNAVAILABLE",
      message: "Marketing Studio requires Premium Starter or higher.",
    })
  })
})
