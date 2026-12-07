import { describe, expect, it, vi } from "vitest"
const { PLAN, ARCHIVED_PLAN, PACK } = vi.hoisted(() => ({
  PLAN: {
    id: "starter",
    name: "SENTINEL_PLAN",
    tagline: "Resolved plan",
    priceUSD: 89.99,
    mirrorCredits: 150_000,
    interval: "monthly",
    active: true,
    features: [],
    sellable: true,
  },
  ARCHIVED_PLAN: {
    id: "archived",
    name: "SENTINEL_ARCHIVED_PLAN",
    tagline: "Archived plan",
    priceUSD: 49,
    mirrorCredits: 50_000,
    interval: "monthly",
    active: true,
    features: [],
    sellable: false,
  },
  PACK: {
    id: "perm_100k",
    label: "SENTINEL_PACK",
    credits: 100_000,
    priceUSD: 20,
  },
}))

vi.mock("@/lib/auth/session", () => ({
  getCurrentUser: vi.fn(async () => ({ id: "user_1" })),
}))

vi.mock("@/lib/billing/credit-service", () => ({
  getAvailableCredits: vi.fn(async () => 100),
}))

vi.mock("@/lib/billing/catalog/customer-catalog", () => ({
  getCustomerCatalogSnapshot: vi.fn(async () => ({
    source: "db",
    plans: [PLAN, ARCHIVED_PLAN],
    packs: [PACK],
  })),
}))

import { GET } from "./route"
import { getCustomerCatalogSnapshot } from "@/lib/billing/catalog/customer-catalog"

describe("GET /api/billing/upgrade-options catalog source", () => {
  it("advises from the published resolver plans and packs", async () => {
    const response = await GET(
      new Request("https://atai.example/api/billing/upgrade-options?required=50000"),
    )
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.data.options).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ kind: "plan", title: "SENTINEL_PLAN" }),
        expect.objectContaining({ kind: "pack", title: "SENTINEL_PACK" }),
      ]),
    )
    expect(body.data.options).not.toEqual(
      expect.arrayContaining([expect.objectContaining({ title: "SENTINEL_ARCHIVED_PLAN" })]),
    )
    expect(getCustomerCatalogSnapshot).toHaveBeenCalledTimes(1)
  })
})
