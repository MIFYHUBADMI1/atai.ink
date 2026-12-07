import "server-only"

import { AppError } from "@/lib/errors"
import {
  buildCustomerCatalogSnapshot,
  selectCustomerPublication,
  type CustomerCatalogSnapshot,
} from "./customer-catalog"
import { mongoCatalogSeedStore, type CatalogSeedStore } from "./seed"
import { getCatalogSource } from "./source"
import type { CatalogProductType } from "./types"

export interface RetirePreview {
  productId: string
  name: string
  type: CatalogProductType
  status: string
  source: "db" | "code"
  publication: { version: string; status: string } | null
  customerEffect: "stays_visible_unsellable" | "removed_from_sale" | "no_visible_change"
  removed: {
    plans: string[]
    packs: string[]
    infrastructure: string[]
  }
  unsellable: string[]
  notes: string[]
}

function difference(before: CustomerCatalogSnapshot, after: CustomerCatalogSnapshot) {
  const afterPlans = new Map(after.plans.map((plan) => [plan.id, plan]))
  const afterPacks = new Set(after.packs.map((pack) => pack.id))
  const afterInfrastructure = new Set(after.infrastructure.map((item) => item.id))
  return {
    removed: {
      plans: before.plans.filter((plan) => !afterPlans.has(plan.id)).map((plan) => plan.name),
      packs: before.packs.filter((pack) => !afterPacks.has(pack.id)).map((pack) => pack.label),
      infrastructure: before.infrastructure
        .filter((item) => !afterInfrastructure.has(item.id))
        .map((item) => item.name),
    },
    unsellable: before.plans
      .filter((plan) => {
        const next = afterPlans.get(plan.id)
        return next && plan.sellable !== false && next.sellable === false
      })
      .map((plan) => plan.name),
  }
}

/**
 * Shows exactly what a retirement changes for customers. It builds the
 * customer snapshot twice against the same publication: once as stored, once
 * with the product retired. No write happens here.
 */
export async function previewRetireCatalogProduct(input: {
  productId: string
  now?: number
  store?: CatalogSeedStore
  env?: NodeJS.ProcessEnv
}): Promise<RetirePreview> {
  const now = input.now ?? Date.now()
  const env = input.env ?? process.env
  const store = input.store ?? (await mongoCatalogSeedStore())
  const [products, versions, publications] = await Promise.all([
    store.listProducts(),
    store.listVersions(),
    store.listCatalogVersions(),
  ])
  const product = products.find((candidate) => candidate.id === input.productId)
  if (!product) {
    throw new AppError("NOT_FOUND", "Catalog product not found.", 404)
  }
  if (getCatalogSource(env) !== "db") {
    return {
      productId: product.id,
      name:
        versions.find((version) => version.id === product.currentVersionId)?.name ?? product.slug,
      type: product.type,
      status: product.status,
      source: "code",
      publication: null,
      customerEffect: "no_visible_change",
      removed: { plans: [], packs: [], infrastructure: [] },
      unsellable: [],
      notes: [
        "CATALOG_AUTHORITY=code, so customers see the code catalog. Retiring this database product changes nothing customers see.",
      ],
    }
  }
  const publication = selectCustomerPublication(publications, now)
  const base = {
    productId: product.id,
    name:
      versions.find((version) => version.id === product.currentVersionId)?.name ?? product.slug,
    type: product.type,
    status: product.status,
    publication: publication
      ? { version: publication.version, status: publication.status }
      : null,
  }

  if (!publication) {
    return {
      ...base,
      source: "db",
      customerEffect: "no_visible_change",
      removed: { plans: [], packs: [], infrastructure: [] },
      unsellable: [],
      notes: [
        publications.length > 0
          ? "The live publication could not be resolved, so customer checkout is failing closed. Fix the publication before retiring."
          : "No database publication is live yet, so customers use the code catalog until one is seeded or published. There is no customer change to preview.",
      ],
    }
  }

  try {
    const before = buildCustomerCatalogSnapshot({
      products,
      versions,
      publication,
      revision: 0,
      publicationVersion: publication.version,
      now,
    })
    const retiredProducts = products.map((candidate) =>
      candidate.id === product.id
        ? {
            ...candidate,
            status: "retired" as const,
            retiredAt: now,
            retireReason: "preview",
          }
        : candidate,
    )
    const after = buildCustomerCatalogSnapshot({
      products: retiredProducts,
      versions,
      publication,
      revision: 0,
      publicationVersion: publication.version,
      now,
    })
    const diff = difference(before, after)
    const changed =
      diff.removed.plans.length > 0 ||
      diff.removed.packs.length > 0 ||
      diff.removed.infrastructure.length > 0 ||
      diff.unsellable.length > 0

    return {
      ...base,
      source: "db",
      customerEffect: !changed
        ? "no_visible_change"
        : product.type === "subscription"
          ? "stays_visible_unsellable"
          : "removed_from_sale",
      ...diff,
      notes: changed
        ? product.type === "subscription"
          ? [
              "Existing subscribers keep this plan and its purchased terms. New customers can no longer buy it.",
            ]
          : ["This product disappears from pricing, billing and checkout."]
        : ["This product is not in the live publication, so retiring it changes nothing customers see."],
    }
  } catch {
    return {
      ...base,
      source: "db",
      customerEffect: "no_visible_change",
      removed: { plans: [], packs: [], infrastructure: [] },
      unsellable: [],
      notes: ["The live publication could not be projected for this preview."],
    }
  }
}
