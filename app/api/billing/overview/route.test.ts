import { beforeEach, describe, expect, it, vi } from "vitest"
const { PLAN, PACK, state } = vi.hoisted(() => ({
  PLAN: {
    id: "starter",
    name: "SENTINEL_PLAN",
    tagline: "Resolved plan",
    priceUSD: 89.99,
    mirrorCredits: 150_000,
    interval: "monthly",
    active: true,
    features: ["Resolved feature"],
  },
  PACK: {
    id: "perm_100k",
    label: "SENTINEL_PACK",
    credits: 100_000,
    priceUSD: 20,
  },
  state: {
    subRows: [] as Array<Record<string, unknown>>,
    entitlementsFail: false,
  },
}))

vi.mock("@/lib/auth/session", () => ({
  requireUser: vi.fn(async () => ({ id: "user_1" })),
}))

vi.mock("@/lib/billing/credit-service", () => ({
  getBalance: vi.fn(async () => ({ total: 100, subscription: 100, permanent: 0 })),
  getCreditHistory: vi.fn(async () => []),
}))

vi.mock("@/lib/db/collections", () => ({
  subscriptionRecordsCol: vi.fn(async () => ({
    find: () => ({
      sort: () => ({
        limit: () => ({
          toArray: async () => state.subRows,
        }),
      }),
    }),
  })),
}))

vi.mock("@/lib/billing/entitlements", () => ({
  resolveEntitlements: vi.fn(async () => {
    if (state.entitlementsFail) throw new Error("entitlements unavailable")
    return { credits: { monthlyGrant: 100 } }
  }),
  getBusinessCount: vi.fn(async () => 0),
  computeUsageAlerts: vi.fn(() => null),
  resolveCommercialPlan: vi.fn(() => ({ commercialPlanId: "premium_starter" })),
}))

vi.mock("@/lib/billing/catalog/customer-catalog", () => ({
  getCustomerCatalogSnapshot: vi.fn(async () => ({
    source: "db",
    plans: [PLAN],
    packs: [PACK],
  })),
}))

import { GET } from "./route"
import { getCustomerCatalogSnapshot } from "@/lib/billing/catalog/customer-catalog"

beforeEach(() => {
  state.subRows = []
  state.entitlementsFail = false
})

describe("GET /api/billing/overview catalog source", () => {
  it("returns the published resolver plans and packs", async () => {
    const response = await GET()
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.data.plans).toEqual([PLAN])
    expect(body.data.packs).toEqual([PACK])
    expect(body.data.catalogSource).toBe("db")
    expect(getCustomerCatalogSnapshot).toHaveBeenCalledTimes(1)
  })

  it("reports the grant the legacy subscriber actually holds", async () => {
    state.subRows = [
      {
        planId: "starter",
        planName: "Starter",
        status: "active",
        currentPeriodEnd: 1_800_000_000_000,
        cancelAtPeriodEnd: false,
        priceUSD: 79,
        mirrorCredits: 150_000,
      },
    ]

    const response = await GET()
    const body = await response.json()

    expect(body.data.subscription).toMatchObject({
      planId: "starter",
      priceUSD: 79,
      monthlyCredits: 150_000,
    })
    expect(body.data.activeCommercialPlanId).toBe("premium_starter")
  })

  it("reports the annual cycle and the pinned annual total", async () => {
    state.subRows = [
      {
        planId: "starter",
        planName: "Starter",
        status: "active",
        currentPeriodEnd: 1_800_000_000_000,
        cancelAtPeriodEnd: false,
        priceUSD: 200,
        mirrorCredits: 25_000,
        billingCycle: "annual",
        purchasedTerms: {
          annual: {
            months: 12,
            monthlyCredits: 25_000,
            totalCredits: 300_000,
            issuance: "upfront",
          },
        },
      },
    ]

    const response = await GET()
    const body = await response.json()

    expect(body.data.subscription).toMatchObject({
      billingCycle: "annual",
      annualCredits: 300_000,
      annualIssuance: "upfront",
    })
  })

  it("still resolves the commercial plan when entitlements fail", async () => {
    state.subRows = [
      {
        planId: "starter",
        planName: "Starter",
        status: "active",
        currentPeriodEnd: null,
        cancelAtPeriodEnd: false,
        mirrorCredits: 150_000,
      },
    ]
    state.entitlementsFail = true

    const response = await GET()
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.data.activeCommercialPlanId).toBe("premium_starter")
  })
})
