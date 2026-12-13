import { beforeEach, afterEach, describe, expect, it, vi } from "vitest"
import { catalogPublicationChecksum } from "@/lib/billing/catalog/code-catalog"
import type {
  CommercialCatalogVersionDoc,
  CommercialProductDoc,
  CommercialProductVersionDoc,
  DodoProductMappingDoc,
} from "@/lib/billing/catalog/types"

const { subFindOne, subUpdateOne, ledgerFindOne, grantSubscriptionCredits, expireSubscriptionCredits, seedStore } =
  vi.hoisted(() => ({
    subFindOne: vi.fn(),
    subUpdateOne: vi.fn(),
    ledgerFindOne: vi.fn(),
    grantSubscriptionCredits: vi.fn(),
    expireSubscriptionCredits: vi.fn(),
    seedStore: { current: null as unknown },
  }))

vi.mock("@/lib/db/collections", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/db/collections")>()
  return {
    ...actual,
    subscriptionRecordsCol: vi.fn(async () => ({
      findOne: subFindOne,
      updateOne: subUpdateOne,
    })),
    creditLedgerCol: vi.fn(async () => ({ findOne: ledgerFindOne })),
  }
})
vi.mock("@/lib/billing/credit-service", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/billing/credit-service")>()
  return {
    ...actual,
    grantSubscriptionCredits,
    expireSubscriptionCredits,
  }
})
vi.mock("@/lib/billing/subscription-payment-grants", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/billing/subscription-payment-grants")>()
  return {
    ...actual,
    findSubscriptionGrantEntry: vi.fn(async () => null),
    linkSubscriptionGrantToPayment: vi.fn(async () => ({ linked: false })),
  }
})
vi.mock("@/lib/billing/catalog/seed", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/billing/catalog/seed")>()
  return {
    ...actual,
    mongoCatalogSeedStore: vi.fn(async () => seedStore.current),
  }
})
vi.mock("@/lib/logging/logger", () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}))

import { processDodoEvent } from "./dodo-event-processing"
import { buildCodeCatalogSnapshot } from "./catalog/code-catalog"
import type { CatalogSeedStore } from "./catalog/seed"

const BASE = 1_700_000_000_000
const ENV = {
  DODO_PAYMENTS_ENVIRONMENT: "test_mode",
  DODO_COMMERCIAL_PRODUCT_STARTER: "dodo_starter_m",
  DODO_COMMERCIAL_PRODUCT_STARTER_ANNUAL: "dodo_starter_y",
  DODO_COMMERCIAL_PRODUCT_GROWTH: "dodo_growth_m",
  DODO_COMMERCIAL_PRODUCT_GROWTH_ANNUAL: "dodo_growth_y",
  DODO_COMMERCIAL_PRODUCT_SCALE: "dodo_scale_m",
  DODO_COMMERCIAL_PRODUCT_SCALE_ANNUAL: "dodo_scale_y",
  DODO_PRODUCT_EXPLORER: "dodo_legacy_explorer",
  DODO_PRODUCT_STARTER: "dodo_legacy_starter",
  DODO_PRODUCT_BUSINESS: "dodo_legacy_business",
  DODO_PRODUCT_PROFESSIONAL: "dodo_legacy_professional",
  DODO_PRODUCT_ENTERPRISE: "dodo_legacy_enterprise",
  DODO_PRODUCT_PERM_100K: "dodo_perm_100k",
  DODO_PRODUCT_PERM_250K: "dodo_perm_250k",
  DODO_PRODUCT_PERM_500K_V2: "dodo_perm_500k_v2",
  DODO_PRODUCT_PERM_1M_V2: "dodo_perm_1m_v2",
  DODO_PRODUCT_PERM_5M_V2: "dodo_perm_5m_v2",
} as NodeJS.ProcessEnv
const ENV_KEYS = [...Object.keys(ENV), "CATALOG_SOURCE", "CATALOG_DB_PUBLIC_READS"]

class MemoryStore implements CatalogSeedStore {
  products = new Map<string, CommercialProductDoc>()
  versions = new Map<string, CommercialProductVersionDoc>()
  mappings = new Map<string, DodoProductMappingDoc>()
  catalogVersions = new Map<string, CommercialCatalogVersionDoc>()

  async hasCatalogVersion(version: string) {
    return this.catalogVersions.has(version)
  }
  async upsertProduct(doc: CommercialProductDoc) {
    if (this.products.has(doc.id)) return "existing" as const
    this.products.set(doc.id, structuredClone(doc))
    return "inserted" as const
  }
  async upsertVersion(doc: CommercialProductVersionDoc) {
    const key = `${doc.productId}:${doc.version}`
    if (this.versions.has(key)) return "existing" as const
    this.versions.set(key, structuredClone(doc))
    return "inserted" as const
  }
  async upsertMapping(doc: DodoProductMappingDoc) {
    const key = `${doc.productVersionId}:${doc.cycle}:${doc.environment}`
    if (this.mappings.has(key)) return "existing" as const
    this.mappings.set(key, structuredClone(doc))
    return "inserted" as const
  }
  async upsertCatalogVersion(doc: CommercialCatalogVersionDoc) {
    if (this.catalogVersions.has(doc.version)) return "existing" as const
    this.catalogVersions.set(doc.version, structuredClone(doc))
    return "inserted" as const
  }
  async listProducts() {
    return [...this.products.values()].map((doc) => structuredClone(doc))
  }
  async listVersions() {
    return [...this.versions.values()].map((doc) => structuredClone(doc))
  }
  async listMappings() {
    return [...this.mappings.values()].map((doc) => structuredClone(doc))
  }
  async getCatalogVersion(version: string) {
    const found = this.catalogVersions.get(version)
    return found ? structuredClone(found) : null
  }
  async listCatalogVersions() {
    return [...this.catalogVersions.values()].map((doc) => structuredClone(doc))
  }
  async listBillingDodoProductIds() {
    return []
  }
}

async function activeStore() {
  const store = new MemoryStore()
  const snapshot = buildCodeCatalogSnapshot({ env: ENV, now: BASE })
  for (const product of snapshot.products) await store.upsertProduct(product)
  for (const version of snapshot.versions) await store.upsertVersion(version)
  for (const mapping of snapshot.mappings) await store.upsertMapping(mapping)
  const ids = snapshot.products
    .filter((product) => product.status === "published" && product.currentVersionId)
    .map((product) => product.currentVersionId as string)
  const publication: CommercialCatalogVersionDoc = {
    id: "CATALOG_ACTIVE_V1",
    version: "CATALOG_ACTIVE_V1",
    status: "active",
    productVersionIds: [...ids].sort(),
    priceBookVersion: "PRICE_BOOK_V2",
    entitlementVersion: "ENT_V2",
    publisher: "test",
    publishedAt: BASE,
    checksum: "",
  }
  publication.checksum = catalogPublicationChecksum({
    version: publication.version,
    productVersionIds: publication.productVersionIds,
    priceBookVersion: publication.priceBookVersion,
    entitlementVersion: publication.entitlementVersion,
  })
  await store.upsertCatalogVersion(publication)
  return store
}

describe("subscription.renewed — active database catalog", () => {
  beforeEach(async () => {
    for (const key of ENV_KEYS) delete process.env[key]
    Object.assign(process.env, ENV, {
      CATALOG_SOURCE: "db",
      CATALOG_DB_PUBLIC_READS: "enabled",
    })
    seedStore.current = await activeStore()
    subFindOne.mockReset().mockResolvedValue(null)
    subUpdateOne.mockReset().mockResolvedValue({ modifiedCount: 1 })
    ledgerFindOne.mockReset().mockResolvedValue(null)
    grantSubscriptionCredits.mockReset().mockResolvedValue(true)
    expireSubscriptionCredits.mockReset().mockResolvedValue(undefined)
  })
  afterEach(() => {
    for (const key of ENV_KEYS) delete process.env[key]
  })

  it("allocates a missing renewal from the database product", async () => {
    const outcome = await processDodoEvent(
      "subscription.renewed",
      {
        subscription_id: "sub_db_renewal",
        product_id: "dodo_growth_m",
        metadata: { userId: "u1", billingCycle: "monthly" },
        next_billing_date: new Date(Date.now() + 30 * 86_400_000).toISOString(),
      },
      "evt_renew_1",
    )

    expect(outcome).toEqual({ status: "processed" })
    expect(grantSubscriptionCredits).toHaveBeenCalledWith(
      expect.objectContaining({ userId: "u1", amount: 360_000, planId: "growth" }),
    )
  })

  it("renews an upfront annual plan with the full annual total", async () => {
    const periodStart = Date.now() - 365 * 86_400_000
    subFindOne.mockResolvedValue({
      id: "sub_upfront",
      userId: "u1",
      dodoSubscriptionId: "sub_upfront",
      planId: "starter",
      planName: "Starter",
      priceUSD: 200,
      mirrorCredits: 25_000,
      status: "active",
      currentPeriodStart: periodStart,
      currentPeriodEnd: periodStart + 365 * 86_400_000,
      cancelAtPeriodEnd: false,
      billingCycle: "annual",
      purchasedTerms: {
        subscriptionId: "sub_upfront",
        dodoSubscriptionId: "sub_upfront",
        planId: "starter",
        planName: "Starter",
        billingInterval: "annual",
        priceMinor: 20_000,
        currency: "USD",
        monthlyCredits: 25_000,
        annual: {
          months: 12,
          monthlyCredits: 25_000,
          totalCredits: 300_000,
          issuance: "upfront",
        },
        bonusCredits: 5_000,
        entitlementSnapshot: {},
        entitlementEvidence: "purchase",
        entitlementVersion: "ENT_V2",
        pricingVersion: "PRICE_BOOK_V3",
        activatedAt: periodStart,
        periodStart,
        periodEnd: periodStart + 365 * 86_400_000,
        source: "activation",
      },
      createdAt: periodStart,
      updatedAt: periodStart,
    })

    const nextBilling = new Date(Date.now() + 365 * 86_400_000).toISOString()
    const outcome = await processDodoEvent(
      "subscription.renewed",
      {
        subscription_id: "sub_upfront",
        product_id: "dodo_starter_y",
        metadata: { userId: "u1", billingCycle: "annual" },
        next_billing_date: nextBilling,
      },
      "evt_renew_upfront",
    )

    expect(outcome).toEqual({ status: "processed" })
    const grant = grantSubscriptionCredits.mock.calls[0][0]
    expect(grant).toMatchObject({ userId: "u1", amount: 300_000, planId: "starter" })
    expect(grant.periodEnd).toBe(new Date(nextBilling).getTime())
  })

  it("keeps a legacy renewal on the legacy allocation", async () => {
    const outcome = await processDodoEvent(
      "subscription.renewed",
      {
        subscription_id: "sub_legacy_renewal",
        product_id: "dodo_legacy_starter",
        metadata: { userId: "u1", planId: "starter", billingCycle: "monthly" },
        next_billing_date: new Date(Date.now() + 30 * 86_400_000).toISOString(),
      },
      "evt_renew_2",
    )

    expect(outcome).toEqual({ status: "processed" })
    expect(grantSubscriptionCredits).toHaveBeenCalledWith(
      expect.objectContaining({ userId: "u1", amount: 300_000, planId: "starter" }),
    )
  })
})
