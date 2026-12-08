import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))

const { mockResolve } = vi.hoisted(() => ({ mockResolve: vi.fn() }))
vi.mock("./published-resolver", () => ({ resolvePublicCommercialCatalog: mockResolve }))

import { buildEntitlementSet } from "@/lib/billing/entitlements/catalog"
import { resolveFreePlanEntitlement } from "./free-plan"

const COUNTS = {
  businesses: 1,
  productionApps: 0,
  subdomains: 0,
  customDomainsConsumed: 0,
}

describe("resolveFreePlanEntitlement", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("uses the published free plan and attaches live counts", async () => {
    const snapshot = buildEntitlementSet("explorer", COUNTS)
    snapshot.businesses.max = 2
    snapshot.access = { useRuntime: false }
    mockResolve.mockResolvedValue({
      entries: [
        {
          product: { type: "subscription" },
          version: { saleMode: "free", entitlement: { snapshot } },
        },
      ],
    })

    const set = await resolveFreePlanEntitlement(COUNTS)
    expect(set?.businesses.max).toBe(2)
    expect(set?.businesses.current).toBe(1)
    expect(set?.entitlementSource).toBe("free")
    expect(set?.access?.useRuntime).toBe(false)
  })

  it("returns null when no free plan is published", async () => {
    mockResolve.mockResolvedValue({ entries: [] })
    await expect(resolveFreePlanEntitlement(COUNTS)).resolves.toBeNull()
  })

  it("returns null when the catalog read fails", async () => {
    mockResolve.mockRejectedValue(new Error("catalog offline"))
    await expect(resolveFreePlanEntitlement(COUNTS)).resolves.toBeNull()
  })
})
