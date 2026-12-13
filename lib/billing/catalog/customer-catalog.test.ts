import { describe, expect, it } from "vitest"
import type {
  CatalogPresentation,
  CatalogSnapshotDoc,
  CatalogStateDoc,
  CommercialCatalogVersionDoc,
  CommercialProductDoc,
  CommercialProductVersionDoc,
  DodoProductMappingDoc,
} from "./types"
import type {
  BillingDodoProductId,
  CatalogSeedStore,
  CatalogWriteOutcome,
} from "./seed"
import {
  buildCustomerCatalogSnapshot,
  loadCustomerCatalogSnapshot,
  selectCustomerPublication,
  validPublication,
} from "./customer-catalog"
import {
  CATALOG_VERSION,
  catalogChecksum,
  catalogPublicationChecksum,
  versionChecksum,
} from "./code-catalog"

const DB_ENV = { CATALOG_SOURCE: "db", CATALOG_DB_PUBLIC_READS: "enabled" }

function activePublication(versionIds: string[], now: number): CommercialCatalogVersionDoc {
  const publication: CommercialCatalogVersionDoc = {
    id: "CATALOG_ACTIVE_TEST",
    version: "CATALOG_ACTIVE_TEST",
    status: "active",
    productVersionIds: [...versionIds].sort(),
    priceBookVersion: "PRICE_BOOK_V2",
    entitlementVersion: "ENT_V2",
    publisher: "test",
    publishedAt: now,
    checksum: "",
  }
  publication.checksum = catalogPublicationChecksum({
    version: publication.version,
    productVersionIds: publication.productVersionIds,
    priceBookVersion: publication.priceBookVersion,
    entitlementVersion: publication.entitlementVersion,
  })
  return publication
}

function seededPublication(
  version: string,
  versionIds: string[],
  publishedAt: number,
): CommercialCatalogVersionDoc {
  const publication = activePublication(versionIds, publishedAt)
  publication.id = version
  publication.version = version
  publication.status = "seeded"
  publication.checksum = catalogPublicationChecksum({
    version: publication.version,
    productVersionIds: publication.productVersionIds,
    priceBookVersion: publication.priceBookVersion,
    entitlementVersion: publication.entitlementVersion,
  })
  return publication
}

const presentation: CatalogPresentation = {
  features: ["One thing"],
  notIncluded: [],
  availability: { agents: true, marketingAutomation: false, knowledgeBase: false },
  popular: false,
  sortOrder: 1,
  provisionalCredits: false,
}

function product(input: Partial<CommercialProductDoc> & { id: string; type: CommercialProductDoc["type"] }): CommercialProductDoc {
  return {
    slug: input.id,
    status: "published",
    currentVersionId: "v1",
    createdBy: "seed",
    createdAt: 1,
    updatedAt: 1,
    ...input,
  }
}

function version(
  input: Partial<CommercialProductVersionDoc> & { id: string; productId: string },
): CommercialProductVersionDoc {
  const result: CommercialProductVersionDoc = {
    version: 1,
    status: "published",
    effectiveAt: 0,
    name: "Plan",
    description: "Description",
    saleMode: "self_serve",
    currency: "USD",
    priceMinor: 1000,
    annualPriceMinor: null,
    billingIntervals: ["monthly"],
    credits: {
      creditType: "subscription",
      monthlyGrant: 1000,
      oneTimeGrant: null,
      annualTotalCredits: null,
      annualMonths: null,
      annualIssuance: null,
      expiresAfterDays: null,
      bonusCredits: null,
    },
    entitlement: null,
    presentation,
    createdBy: "seed",
    createdAt: 1,
    changeSummary: "seed",
    checksum: "",
    ...input,
  }
  result.checksum = versionChecksum(result)
  return result
}

describe("validPublication", () => {
  it("rejects duplicate publication membership", () => {
    expect(validPublication(activePublication(["v1", "v1"], 1), 2)).toBe(false)
  })
})

describe("selectCustomerPublication", () => {
  it("uses the newest seeded publication when several seed versions exist", () => {
    const older = seededPublication("CATALOG_V1", ["v1"], 10)
    const newer = seededPublication("CATALOG_V2", ["v1"], 20)

    expect(selectCustomerPublication([older, newer], 30)?.version).toBe("CATALOG_V2")
    expect(selectCustomerPublication([newer, older], 30)?.version).toBe("CATALOG_V2")
  })
})

describe("buildCustomerCatalogSnapshot", () => {
  it("refuses a publication whose checksum does not match", () => {
    const prod = product({ id: "prod_subscription_bad_publication", type: "subscription" })
    const current = version({ id: "v1", productId: prod.id })
    const publication = activePublication([current.id], 1)
    publication.checksum = "bad"

    expect(() =>
      buildCustomerCatalogSnapshot({
        products: [prod],
        versions: [current],
        publication,
        revision: 1,
        publicationVersion: publication.version,
        now: 2,
      }),
    ).toThrow()
  })

  it("refuses a publication whose version checksum does not match", () => {
    const prod = product({ id: "prod_subscription_bad", type: "subscription" })
    const bad = version({ id: "v1", productId: prod.id })
    bad.checksum = "bad"

    expect(() =>
      buildCustomerCatalogSnapshot({
        products: [prod],
        versions: [bad],
        publication: activePublication([bad.id], 1),
        revision: 1,
        publicationVersion: "CATALOG_ACTIVE_TEST",
        now: 2,
      }),
    ).toThrow()
  })

  it("skips archived history in a legacy seeded publication", () => {
    const prod = product({ id: "prod_subscription_history", type: "subscription" })
    const current = version({ id: "v1", productId: prod.id, name: "Current" })
    const historical = version({
      id: "v0",
      productId: prod.id,
      version: 0,
      status: "archived",
      name: "Old",
    })
    const seeded = {
      ...activePublication([current.id, historical.id], 1),
      status: "seeded" as const,
    }

    const snapshot = buildCustomerCatalogSnapshot({
      products: [prod],
      versions: [current, historical],
      publication: seeded,
      revision: 1,
      publicationVersion: seeded.version,
      now: 2,
    })

    expect(snapshot.plans.map((plan) => plan.name)).toEqual(["Current"])
  })

  it("keeps published products and drops drafts, future versions and legacy-only versions", () => {
    const products = [
      product({ id: "prod_subscription_explorer", type: "subscription" }),
      product({ id: "prod_subscription_draft", type: "subscription", status: "draft" }),
      product({ id: "prod_subscription_future", type: "subscription" }),
      product({ id: "prod_subscription_legacy", type: "subscription" }),
    ]
    const versions = [
      version({ id: "v1", productId: "prod_subscription_explorer", name: "Explorer", priceMinor: 0, saleMode: "free" }),
      version({ id: "v1", productId: "prod_subscription_draft", name: "Draft" }),
      version({ id: "v1", productId: "prod_subscription_future", name: "Future", effectiveAt: 5_000 }),
      version({ id: "v1", productId: "prod_subscription_legacy", name: "Legacy", saleMode: "legacy_renewal_only" }),
    ]

    const snapshot = buildCustomerCatalogSnapshot({
      products,
      versions,
      revision: 3,
      publicationVersion: "v3",
      now: 1_000,
    })

    expect(snapshot.plans.map((plan) => plan.name)).toEqual(["Explorer"])
    expect(snapshot.plans[0]).toMatchObject({ id: "explorer", sellable: true })
    expect(snapshot.revision).toBe(3)
    expect(snapshot.publicationVersion).toBe("v3")
  })

  it("keeps a retired plan visible but not sellable, and hides retired packs", () => {
    const products = [
      product({
        id: "prod_subscription_legacy",
        type: "subscription",
        status: "retired",
        retiredAt: 2,
      }),
      product({ id: "prod_pack_legacy", type: "credit_pack", status: "archived" }),
      product({ id: "prod_pack_live", type: "credit_pack" }),
    ]
    const versions = [
      version({ id: "v1", productId: "prod_subscription_legacy", name: "Legacy plan" }),
      version({
        id: "v1",
        productId: "prod_pack_legacy",
        name: "Legacy pack",
        credits: {
          creditType: "permanent",
          monthlyGrant: null,
          oneTimeGrant: 500,
          annualTotalCredits: null,
          annualMonths: null,
          annualIssuance: null,
          expiresAfterDays: null,
          bonusCredits: null,
        },
      }),
      version({
        id: "v1",
        productId: "prod_pack_live",
        name: "Live pack",
        credits: {
          creditType: "permanent",
          monthlyGrant: null,
          oneTimeGrant: 500,
          annualTotalCredits: null,
          annualMonths: null,
          annualIssuance: null,
          expiresAfterDays: null,
          bonusCredits: null,
        },
      }),
    ]

    const snapshot = buildCustomerCatalogSnapshot({
      products,
      versions,
      revision: 4,
      publicationVersion: null,
      now: 1_000,
    })

    expect(snapshot.plans).toHaveLength(1)
    expect(snapshot.plans[0]).toMatchObject({ name: "Legacy plan", sellable: false })
    expect(snapshot.packs.map((pack) => pack.label)).toEqual(["Live pack"])
  })

  it("refuses a publication that names one product twice", () => {
    const products = [product({ id: "prod_subscription_starter", type: "subscription" })]
    const versions = [
      version({ id: "v1", productId: "prod_subscription_starter", name: "Starter" }),
      version({ id: "v2", productId: "prod_subscription_starter", name: "Starter v2" }),
    ]
    expect(() =>
      buildCustomerCatalogSnapshot({
        products,
        versions,
        publication: activePublication(["v1", "v2"], 1),
        revision: 1,
        publicationVersion: "CATALOG_ACTIVE_TEST",
        now: 2,
      }),
    ).toThrow()
  })

  it("marks an archived plan as not sellable", () => {
    const products = [
      product({ id: "prod_subscription_archived", type: "subscription", status: "archived" }),
    ]
    const versions = [
      version({ id: "v1", productId: "prod_subscription_archived", name: "Archived plan" }),
    ]

    const snapshot = buildCustomerCatalogSnapshot({
      products,
      versions,
      revision: 1,
      publicationVersion: null,
      now: 1_000,
    })

    expect(snapshot.plans).toHaveLength(1)
    expect(snapshot.plans[0]).toMatchObject({ name: "Archived plan", sellable: false })
  })

  it("uses active publication membership instead of every published product", () => {
    const products = [
      product({ id: "prod_subscription_live", type: "subscription" }),
      product({ id: "prod_subscription_unlisted", type: "subscription" }),
      product({ id: "prod_subscription_archived", type: "subscription", status: "archived" }),
    ]
    const versions = [
      version({ id: "v1", productId: "prod_subscription_live", name: "Live" }),
      version({ id: "v2", productId: "prod_subscription_unlisted", name: "Unlisted" }),
      version({ id: "v3", productId: "prod_subscription_archived", name: "Archived" }),
    ]

    const snapshot = buildCustomerCatalogSnapshot({
      products,
      versions,
      publication: activePublication(["v1", "v3"], 1),
      revision: 1,
      publicationVersion: "CATALOG_ACTIVE_TEST",
      now: 1_000,
    })

    expect(snapshot.plans.map((plan) => plan.name)).toEqual(["Live", "Archived"])
    expect(snapshot.plans.find((plan) => plan.name === "Archived")?.sellable).toBe(false)
  })

  it("sorts sellable products ahead of retired ones", () => {
    const products = [
      product({ id: "prod_subscription_retired", type: "subscription", status: "retired", retiredAt: 2 }),
      product({ id: "prod_subscription_live", type: "subscription" }),
    ]
    const versions = [
      version({ id: "v1", productId: "prod_subscription_retired", name: "Retired", presentation: { ...presentation, sortOrder: 0 } }),
      version({ id: "v1", productId: "prod_subscription_live", name: "Live", presentation: { ...presentation, sortOrder: 9 } }),
    ]

    const snapshot = buildCustomerCatalogSnapshot({
      products,
      versions,
      revision: 1,
      publicationVersion: null,
      now: 1_000,
    })

    expect(snapshot.plans.map((plan) => plan.name)).toEqual(["Live", "Retired"])
  })
})

class MemoryStore implements CatalogSeedStore {
  products = new Map<string, CommercialProductDoc>()
  versions = new Map<string, CommercialProductVersionDoc>()
  mappings = new Map<string, DodoProductMappingDoc>()
  catalogVersions = new Map<string, CommercialCatalogVersionDoc>()
  state: CatalogStateDoc | null = null
  snapshot: CatalogSnapshotDoc | null = null

  private upsert<T>(map: Map<string, T>, key: string, doc: T): CatalogWriteOutcome {
    if (map.has(key)) return "existing"
    map.set(key, structuredClone(doc))
    return "inserted"
  }

  async hasCatalogVersion(version: string) {
    return this.catalogVersions.has(version)
  }

  async upsertProduct(doc: CommercialProductDoc) {
    return this.upsert(this.products, doc.id, doc)
  }

  async upsertVersion(doc: CommercialProductVersionDoc) {
    return this.upsert(this.versions, doc.id, doc)
  }

  async upsertMapping(doc: DodoProductMappingDoc) {
    return this.upsert(this.mappings, `${doc.productVersionId}:${doc.cycle}`, doc)
  }

  async upsertCatalogVersion(doc: CommercialCatalogVersionDoc) {
    return this.upsert(this.catalogVersions, doc.version, doc)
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
    const doc = this.catalogVersions.get(version)
    return doc ? structuredClone(doc) : null
  }

  async listCatalogVersions() {
    return [...this.catalogVersions.values()].map((doc) => structuredClone(doc))
  }

  async listBillingDodoProductIds(): Promise<BillingDodoProductId[]> {
    return []
  }

  async ensureCatalogState(now: number) {
    if (this.state) return "existing" as const
    this.state = { id: "active", revision: 1, activePublicationVersion: null, updatedAt: now }
    return "created" as const
  }

  async getCatalogState() {
    return this.state ? structuredClone(this.state) : null
  }

  async bumpCatalogRevision(input: { now: number; publicationVersion?: string | null }) {
    if (!this.state) {
      this.state = { id: "active", revision: 1, activePublicationVersion: null, updatedAt: input.now }
    } else {
      this.state.revision += 1
      this.state.updatedAt = input.now
    }
    if (input.publicationVersion !== undefined) {
      this.state.activePublicationVersion = input.publicationVersion
    }
    return this.state.revision
  }

  async getCatalogSnapshot() {
    return this.snapshot ? structuredClone(this.snapshot) : null
  }

  async saveCatalogSnapshot(doc: CatalogSnapshotDoc) {
    this.snapshot = structuredClone(doc)
  }
}

describe("loadCustomerCatalogSnapshot", () => {
  it("seeds an empty database and serves the seeded publication", async () => {
    const store = new MemoryStore()

    const snapshot = await loadCustomerCatalogSnapshot({ store, env: DB_ENV, now: Date.now() })

    expect(snapshot.source).toBe("db")
    expect(snapshot.publicationVersion).toBe(CATALOG_VERSION)
    expect(snapshot.plans.length).toBeGreaterThan(0)
    expect(store.products.size).toBeGreaterThan(0)
    expect(store.state).not.toBeNull()
    expect(snapshot.revision).toBe(store.state?.revision)
  })

  it("serves the stored snapshot when its revision is current", async () => {
    const store = new MemoryStore()
    const checksum = catalogChecksum({ revision: 7, plans: [], packs: [], infrastructure: [] })
    store.state = { id: "active", revision: 7, activePublicationVersion: null, updatedAt: 1 }
    store.snapshot = {
      id: "active",
      revision: 7,
      publicationVersion: null,
      checksum,
      snapshot: {
        displayVersion: 2,
        revision: 7,
        source: "db",
        plans: [],
        packs: [],
        infrastructure: [],
        publicationVersion: null,
        checksum,
        resolvedAt: 1,
      },
      updatedAt: 1,
    }

    const snapshot = await loadCustomerCatalogSnapshot({ store, env: DB_ENV, now: 2_000 })

    expect(snapshot.checksum).toBe(checksum)
    expect(snapshot.plans).toEqual([])
  })

  it("ignores a stored snapshot whose document checksum does not match", async () => {
    const store = new MemoryStore()
    const checksum = catalogChecksum({ revision: 7, plans: [], packs: [], infrastructure: [] })
    store.state = { id: "active", revision: 7, activePublicationVersion: null, updatedAt: 1 }
    store.snapshot = {
      id: "active",
      revision: 7,
      publicationVersion: null,
      checksum: "bad",
      snapshot: {
        displayVersion: 2,
        revision: 7,
        source: "db",
        plans: [],
        packs: [],
        infrastructure: [],
        publicationVersion: null,
        checksum,
        resolvedAt: 1,
      },
      updatedAt: 1,
    }
    const snapshot = await loadCustomerCatalogSnapshot({ store, env: DB_ENV, now: 2_000 })
    expect(snapshot.source).toBe("db")
    expect(snapshot.plans.length).toBeGreaterThan(0)
  })

  it("ignores a stored snapshot whose checksum does not match", async () => {
    const store = new MemoryStore()
    store.state = { id: "active", revision: 7, activePublicationVersion: null, updatedAt: 1 }
    store.snapshot = {
      id: "active",
      revision: 7,
      publicationVersion: null,
      checksum: "bad",
      snapshot: {
        displayVersion: 2,
        revision: 7,
        source: "db",
        plans: [],
        packs: [],
        infrastructure: [],
        publicationVersion: null,
        checksum: "bad",
        resolvedAt: 1,
      },
      updatedAt: 1,
    }

    const snapshot = await loadCustomerCatalogSnapshot({ store, env: DB_ENV, now: 2_000 })

    expect(snapshot.source).toBe("db")
    expect(snapshot.plans.length).toBeGreaterThan(0)
    expect(snapshot.checksum).not.toBe("bad")
  })

  it("rebuilds and saves when the revision moved on", async () => {
    const store = new MemoryStore()
    store.state = { id: "active", revision: 8, activePublicationVersion: null, updatedAt: 1 }
    store.snapshot = {
      id: "active",
      revision: 7,
      publicationVersion: null,
      checksum: "stale",
      snapshot: {
        displayVersion: 2,
        revision: 7,
        source: "db",
        plans: [],
        packs: [],
        infrastructure: [],
        publicationVersion: null,
        checksum: "stale",
        resolvedAt: 1,
      },
      updatedAt: 1,
    }
    store.products.set(
      "prod_subscription_explorer",
      product({ id: "prod_subscription_explorer", type: "subscription" }),
    )
    store.versions.set(
      "v1",
      version({ id: "v1", productId: "prod_subscription_explorer", name: "Explorer" }),
    )
    store.catalogVersions.set("CATALOG_ACTIVE_TEST", activePublication(["v1"], 1))

    const snapshot = await loadCustomerCatalogSnapshot({ store, env: DB_ENV, now: 2_000 })

    expect(snapshot.revision).toBe(8)
    expect(snapshot.plans.map((plan) => plan.name)).toEqual(["Explorer"])
    expect(store.snapshot?.revision).toBe(8)
  })

  it("fails closed instead of showing code prices when the live publication is invalid", async () => {
    const store = new MemoryStore()
    store.catalogVersions.set("CATALOG_ACTIVE_TEST", activePublication(["missing_version"], 1))

    await expect(
      loadCustomerCatalogSnapshot({ store, env: DB_ENV, now: 2_000 }),
    ).rejects.toMatchObject({ reason: "PUBLICATION_MEMBERSHIP_INVALID" })
  })

  it("fails closed in strict mode when the catalog store cannot be read", async () => {
    const store = new MemoryStore()
    store.listProducts = async () => {
      throw new Error("database unavailable")
    }

    await expect(
      loadCustomerCatalogSnapshot({ store, env: DB_ENV, now: 2_000, strict: true }),
    ).rejects.toMatchObject({ reason: "DB_UNAVAILABLE" })
  })

  it("fails closed when more than one publication is active", async () => {
    const store = new MemoryStore()
    store.products.set(
      "prod_subscription_explorer",
      product({ id: "prod_subscription_explorer", type: "subscription" }),
    )
    store.versions.set(
      "v1",
      version({ id: "v1", productId: "prod_subscription_explorer", name: "Explorer" }),
    )
    store.catalogVersions.set("CATALOG_ACTIVE_TEST", activePublication(["v1"], 1))
    store.catalogVersions.set(
      "CATALOG_ACTIVE_TEST_2",
      { ...activePublication(["v1"], 1), id: "CATALOG_ACTIVE_TEST_2", version: "CATALOG_ACTIVE_TEST_2" },
    )

    await expect(
      loadCustomerCatalogSnapshot({ store, env: DB_ENV, now: 2_000 }),
    ).rejects.toMatchObject({ reason: "MULTIPLE_ACTIVE_PUBLICATIONS" })
  })
})
