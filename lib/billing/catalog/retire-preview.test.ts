import { describe, expect, it } from "vitest"
import { catalogPublicationChecksum, versionChecksum } from "./code-catalog"
import { previewRetireCatalogProduct } from "./retire-preview"
import type { CatalogSeedStore } from "./seed"
import type {
  CatalogPresentation,
  CommercialCatalogVersionDoc,
  CommercialProductDoc,
  CommercialProductVersionDoc,
} from "./types"

const NOW = 1_800_000_000_000

const presentation: CatalogPresentation = {
  features: ["One thing"],
  notIncluded: [],
  availability: { agents: true, marketingAutomation: false, knowledgeBase: false },
  popular: false,
  sortOrder: 1,
  provisionalCredits: false,
}

function product(
  input: Partial<CommercialProductDoc> & { id: string; type: CommercialProductDoc["type"] },
): CommercialProductDoc {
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
    priceMinor: 1_000,
    annualPriceMinor: null,
    billingIntervals: ["monthly"],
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

function publication(versionIds: string[]): CommercialCatalogVersionDoc {
  const doc: CommercialCatalogVersionDoc = {
    id: "CATALOG_ACTIVE_TEST",
    version: "CATALOG_ACTIVE_TEST",
    status: "active",
    productVersionIds: [...versionIds].sort(),
    priceBookVersion: "PRICE_BOOK_V2",
    entitlementVersion: "ENT_V2",
    publisher: "test",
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

function store(
  products: CommercialProductDoc[],
  versions: CommercialProductVersionDoc[],
  publications: CommercialCatalogVersionDoc[],
): CatalogSeedStore {
  return {
    listProducts: async () => structuredClone(products),
    listVersions: async () => structuredClone(versions),
    listCatalogVersions: async () => structuredClone(publications),
  } as unknown as CatalogSeedStore
}

describe("previewRetireCatalogProduct", () => {
  it("shows a retired subscription staying visible but no longer sellable", async () => {
    const products = [product({ id: "prod_subscription_starter", type: "subscription" })]
    const versions = [
      version({ id: "v1", productId: "prod_subscription_starter", name: "Starter" }),
    ]

    const preview = await previewRetireCatalogProduct({
      productId: "prod_subscription_starter",
      store: store(products, versions, [publication(["v1"])]),
      now: NOW,
    })

    expect(preview).toMatchObject({
      source: "db",
      customerEffect: "stays_visible_unsellable",
      unsellable: ["Starter"],
      removed: { plans: [], packs: [], infrastructure: [] },
    })
  })

  it("shows a retired credit pack disappearing from customer offers", async () => {
    const products = [product({ id: "prod_pack_credits", type: "credit_pack" })]
    const versions = [
      version({
        id: "v1",
        productId: "prod_pack_credits",
        name: "Credits",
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
      }),
    ]

    const preview = await previewRetireCatalogProduct({
      productId: "prod_pack_credits",
      store: store(products, versions, [publication(["v1"])]),
      now: NOW,
    })

    expect(preview.customerEffect).toBe("removed_from_sale")
    expect(preview.removed.packs).toEqual(["Credits"])
  })

  it("reports no customer change when the product is not in the live publication", async () => {
    const products = [
      product({ id: "prod_subscription_starter", type: "subscription" }),
      product({ id: "prod_subscription_other", type: "subscription" }),
    ]
    const versions = [
      version({ id: "v_starter", productId: "prod_subscription_starter", name: "Starter" }),
      version({ id: "v_other", productId: "prod_subscription_other", name: "Other" }),
    ]

    const preview = await previewRetireCatalogProduct({
      productId: "prod_subscription_starter",
      store: store(products, versions, [publication(["v_other"])]),
      now: NOW,
    })

    expect(preview.customerEffect).toBe("no_visible_change")
    expect(preview.removed.plans).toEqual([])
    expect(preview.unsellable).toEqual([])
  })

  it("reports no customer change when the code catalog is authoritative", async () => {
    const products = [product({ id: "prod_subscription_starter", type: "subscription" })]
    const versions = [
      version({ id: "v1", productId: "prod_subscription_starter", name: "Starter" }),
    ]

    const preview = await previewRetireCatalogProduct({
      productId: "prod_subscription_starter",
      store: store(products, versions, [publication(["v1"])]),
      env: { CATALOG_AUTHORITY: "code" },
      now: NOW,
    })

    expect(preview.source).toBe("code")
    expect(preview.customerEffect).toBe("no_visible_change")
  })

  it("returns 404 for an unknown product", async () => {
    await expect(
      previewRetireCatalogProduct({
        productId: "missing",
        store: store([], [], []),
        now: NOW,
      }),
    ).rejects.toMatchObject({ code: "NOT_FOUND", status: 404 })
  })
})
