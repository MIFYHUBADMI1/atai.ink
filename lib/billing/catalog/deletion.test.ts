import { beforeEach, describe, expect, it, vi } from "vitest"
import { catalogPublicationChecksum, versionChecksum } from "./code-catalog"
import {
  deleteCatalogProduct,
  type CatalogDeletionStore,
  type CatalogDodoArchiver,
} from "./deletion"
import type {
  CatalogPresentation,
  CommercialCatalogVersionDoc,
  CommercialProductDoc,
  CommercialProductVersionDoc,
  DodoProductMappingDoc,
} from "./types"

const audit = vi.hoisted(() => ({ logAuditAction: vi.fn() }))
vi.mock("@/lib/infrastructure/audit", () => ({ logAuditAction: audit.logAuditAction }))

const NOW = 1_800_000_000_000
const ACTOR = { id: "admin_1", email: "admin@example.com" }

const presentation: CatalogPresentation = {
  features: ["Feature"],
  notIncluded: [],
  availability: { agents: false, marketingAutomation: false, knowledgeBase: false },
  popular: false,
  sortOrder: 1,
  provisionalCredits: false,
}

function product(
  id: string,
  type: CommercialProductDoc["type"],
  slug: string,
  currentVersionId: string,
): CommercialProductDoc {
  return {
    id,
    type,
    slug,
    status: "published",
    currentVersionId,
    createdBy: "seed",
    createdAt: 1,
    updatedAt: 10,
  }
}

function version(
  id: string,
  productId: string,
  name: string,
  input: Partial<CommercialProductVersionDoc> = {},
): CommercialProductVersionDoc {
  const doc: CommercialProductVersionDoc = {
    id,
    productId,
    version: 1,
    status: "published",
    effectiveAt: 0,
    name,
    description: "Description",
    saleMode: "self_serve",
    currency: "USD",
    priceMinor: 1_000,
    annualPriceMinor: null,
    billingIntervals: [],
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
    entitlement: null,
    presentation,
    createdBy: "seed",
    createdAt: 1,
    changeSummary: "seed",
    checksum: "",
    ...input,
  }
  doc.checksum = versionChecksum(doc)
  return doc
}

function publication(
  versionIds: string[],
  status: CommercialCatalogVersionDoc["status"] = "seeded",
): CommercialCatalogVersionDoc {
  const doc: CommercialCatalogVersionDoc = {
    id: status === "active" ? "CATALOG_ACTIVE" : "CATALOG_SEEDED",
    version: status === "active" ? "CATALOG_ACTIVE" : "CATALOG_SEEDED",
    status,
    productVersionIds: [...versionIds].sort(),
    priceBookVersion: "PRICE_BOOK_V2",
    entitlementVersion: "ENT_V2",
    publisher: "seed",
    publishedAt: 1,
    checksum: "",
  }
  doc.checksum = catalogPublicationChecksum({
    version: doc.version,
    productVersionIds: doc.productVersionIds,
    priceBookVersion: doc.priceBookVersion,
    entitlementVersion: doc.entitlementVersion,
  })
  return doc
}

function mapping(
  productVersionId: string,
  dodoProductId: string,
  environment: DodoProductMappingDoc["environment"] = "live_mode",
): DodoProductMappingDoc {
  return {
    productVersionId,
    cycle: "one_time",
    environment,
    dodoProductId,
    dodoProductName: "Pack",
    dodoPriceMinor: 1_000,
    dodoCurrency: "USD",
    dodoInterval: "one_time",
    status: "valid",
    lastSyncedAt: 1,
  }
}

class MemoryDeletionStore implements CatalogDeletionStore {
  products = new Map<string, CommercialProductDoc>()
  versions = new Map<string, CommercialProductVersionDoc>()
  publications = new Map<string, CommercialCatalogVersionDoc>()
  mappings = new Map<string, DodoProductMappingDoc>()
  subscriptions: Array<{ id: string; status: string }> = []
  deleteOutcome: "ok" | "conflict" = "ok"
  lastDelete: Parameters<CatalogDeletionStore["deleteProduct"]>[0] | null = null

  async listProducts() {
    return [...this.products.values()].map((value) => structuredClone(value))
  }

  async listVersions() {
    return [...this.versions.values()].map((value) => structuredClone(value))
  }

  async listCatalogVersions() {
    return [...this.publications.values()].map((value) => structuredClone(value))
  }

  async listMappings() {
    return [...this.mappings.values()].map((value) => structuredClone(value))
  }

  async listSubscriptionsForProduct() {
    return structuredClone(this.subscriptions)
  }

  async deleteProduct(input: Parameters<CatalogDeletionStore["deleteProduct"]>[0]) {
    this.lastDelete = structuredClone(input)
    if (this.deleteOutcome === "conflict") return "conflict" as const
    this.products.delete(input.productId)
    for (const id of input.versionIds) this.versions.delete(id)
    for (const [key, value] of this.mappings) {
      if (input.versionIds.includes(value.productVersionId)) this.mappings.delete(key)
    }
    if (input.currentPublication && input.replacementPublication) {
      this.publications.set(input.currentPublication.version, {
        ...input.currentPublication,
        status: "superseded",
      })
      this.publications.set(input.replacementPublication.version, input.replacementPublication)
    }
    return "ok" as const
  }
}

function storeWithPackPair(): MemoryDeletionStore {
  const store = new MemoryDeletionStore()
  store.products.set("prod_pack_old", product("prod_pack_old", "credit_pack", "old-pack", "old_v1"))
  store.products.set("prod_pack_keep", product("prod_pack_keep", "credit_pack", "keep-pack", "keep_v1"))
  store.versions.set("old_v1", version("old_v1", "prod_pack_old", "Old pack"))
  store.versions.set("keep_v1", version("keep_v1", "prod_pack_keep", "Keep pack"))
  store.publications.set("CATALOG_SEEDED", publication(["old_v1", "keep_v1"]))
  store.mappings.set("old_v1:one_time:live_mode", mapping("old_v1", "dodo_old"))
  return store
}

function dodo(overrides: Partial<CatalogDodoArchiver> = {}): CatalogDodoArchiver & {
  archive: ReturnType<typeof vi.fn>
  restore: ReturnType<typeof vi.fn>
} {
  return {
    archive: vi.fn(async () => {}),
    restore: vi.fn(async () => {}),
    ...overrides,
  } as CatalogDodoArchiver & { archive: ReturnType<typeof vi.fn>; restore: ReturnType<typeof vi.fn> }
}

describe("deleteCatalogProduct", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    audit.logAuditAction.mockResolvedValue(undefined)
  })

  it("deletes the product, versions and mappings, archives Dodo, and replaces the live publication", async () => {
    const store = storeWithPackPair()
    const archiver = dodo()

    const result = await deleteCatalogProduct({
      productId: "prod_pack_old",
      body: { expectedUpdatedAt: 10, reason: "No longer supported" },
      actor: ACTOR,
      store,
      dodo: archiver,
      now: NOW,
    })

    expect(result).toMatchObject({
      productId: "prod_pack_old",
      status: "deleted",
      versionsDeleted: 1,
      mappingsDeleted: 1,
      archivedDodoProductIds: ["dodo_old"],
    })
    expect(store.products.has("prod_pack_old")).toBe(false)
    expect(store.versions.has("old_v1")).toBe(false)
    expect(store.mappings.size).toBe(0)
    expect(store.publications.get("CATALOG_SEEDED")?.status).toBe("superseded")
    const replacement = store.publications.get(result.publicationVersion ?? "")
    expect(replacement?.productVersionIds).toEqual(["keep_v1"])
    expect(archiver.archive).toHaveBeenCalledWith([
      { productId: "dodo_old", environment: "live_mode" },
    ])
    expect(archiver.restore).not.toHaveBeenCalled()
    expect(audit.logAuditAction).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "catalog.product.delete",
        metadata: expect.objectContaining({ reason: "No longer supported" }),
      }),
    )
  })

  it("refuses a subscription that still has a live subscriber", async () => {
    const store = new MemoryDeletionStore()
    store.products.set("prod_sub_starter", product("prod_sub_starter", "subscription", "starter", "starter_v1"))
    store.versions.set(
      "starter_v1",
      version("starter_v1", "prod_sub_starter", "Starter", {
        credits: {
          creditType: "subscription",
          monthlyGrant: 1_000,
          oneTimeGrant: null,
          annualTotalCredits: null,
          annualMonths: null,
          annualIssuance: null,
          expiresAfterDays: null,
          bonusCredits: null,
        },
        billingIntervals: ["monthly"],
      }),
    )
    store.publications.set("CATALOG_SEEDED", publication(["starter_v1"]))
    store.subscriptions = [{ id: "sub_1", status: "active" }]
    const archiver = dodo()

    await expect(
      deleteCatalogProduct({
        productId: "prod_sub_starter",
        body: { expectedUpdatedAt: 10, reason: "No longer supported" },
        actor: ACTOR,
        store,
        dodo: archiver,
        now: NOW,
      }),
    ).rejects.toMatchObject({ code: "CATALOG_CONFLICT" })
    expect(store.lastDelete).toBeNull()
    expect(archiver.archive).not.toHaveBeenCalled()
  })

  it("refuses to delete the last product in the live publication", async () => {
    const store = new MemoryDeletionStore()
    store.products.set("prod_pack_only", product("prod_pack_only", "credit_pack", "only", "only_v1"))
    store.versions.set("only_v1", version("only_v1", "prod_pack_only", "Only pack"))
    store.publications.set("CATALOG_SEEDED", publication(["only_v1"]))

    await expect(
      deleteCatalogProduct({
        productId: "prod_pack_only",
        body: { expectedUpdatedAt: 10, reason: "No longer supported" },
        actor: ACTOR,
        store,
        dodo: dodo(),
        now: NOW,
      }),
    ).rejects.toMatchObject({ code: "CATALOG_CONFLICT" })
  })

  it("does not delete catalog rows when Dodo archive fails", async () => {
    const store = storeWithPackPair()
    const archiver = dodo()
    archiver.archive.mockRejectedValue(new Error("Dodo unavailable"))

    await expect(
      deleteCatalogProduct({
        productId: "prod_pack_old",
        body: { expectedUpdatedAt: 10, reason: "No longer supported" },
        actor: ACTOR,
        store,
        dodo: archiver,
        now: NOW,
      }),
    ).rejects.toThrow("Dodo unavailable")
    expect(store.lastDelete).toBeNull()
    expect(store.products.has("prod_pack_old")).toBe(true)
  })

  it("restores Dodo products when the catalog write conflicts", async () => {
    const store = storeWithPackPair()
    store.deleteOutcome = "conflict"
    const archiver = dodo()

    await expect(
      deleteCatalogProduct({
        productId: "prod_pack_old",
        body: { expectedUpdatedAt: 10, reason: "No longer supported" },
        actor: ACTOR,
        store,
        dodo: archiver,
        now: NOW,
      }),
    ).rejects.toMatchObject({ code: "CATALOG_CONFLICT" })
    expect(archiver.archive).toHaveBeenCalled()
    expect(archiver.restore).toHaveBeenCalledWith([
      { productId: "dodo_old", environment: "live_mode" },
    ])
  })

  it("does not rewrite the publication when the product is not in it", async () => {
    const store = storeWithPackPair()
    const oldPublication = publication(["keep_v1"])
    store.publications.set("CATALOG_SEEDED", oldPublication)

    const result = await deleteCatalogProduct({
      productId: "prod_pack_old",
      body: { expectedUpdatedAt: 10, reason: "No longer supported" },
      actor: ACTOR,
      store,
      dodo: dodo(),
      now: NOW,
    })

    expect(result.publicationVersion).toBeNull()
    expect(store.publications.get("CATALOG_SEEDED")).toEqual(oldPublication)
  })
})
