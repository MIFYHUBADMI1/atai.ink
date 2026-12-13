import { unstable_cache } from "next/cache"
import type { PermanentCreditPack, SubscriptionPlan } from "@/lib/billing/config"
import { logger } from "@/lib/logging/logger"
import { catalogChecksum, catalogPublicationChecksum, versionChecksum } from "./code-catalog"
import { getCatalogSource, isCatalogDbPublicReadEnabled } from "./source"
import {
  PublishedCatalogError,
  resolveCommercialCatalog,
  selectNewestSeededPublication,
  toCreditPack,
  toInfrastructure,
  toSubscriptionPlan,
  type PublishedInfrastructureProduct,
} from "./published-resolver"
import { CUSTOMER_CATALOG_TAG } from "./revalidate"
import {
  ensureCommercialCatalogSeeded,
  mongoCatalogSeedStore,
  type CatalogSeedStore,
} from "./seed"
import type {
  CatalogSnapshotDoc,
  CatalogStateDoc,
  CommercialCatalogVersionDoc,
  CommercialProductDoc,
  CommercialProductVersionDoc,
} from "./types"

/**
 * The catalog a customer surface renders. It reads the active publication and
 * projects only the products that may be offered. Pricing, billing, onboarding
 * and checkout all use this snapshot, while webhooks keep using the explicit
 * publication resolver. Activating a publication, archiving or retiring a
 * product is therefore visible on the next request.
 *
 * A retired plan is kept in `plans` with `sellable: false` so a subscriber
 * whose plan is no longer sold still sees the plan they hold. Every buyer
 * surface must filter on `sellable`.
 */
export interface CustomerCatalogSnapshot {
  /** Bumped when the projection gains a field the stored snapshot must carry. */
  displayVersion: number
  revision: number
  source: "db" | "code"
  plans: SubscriptionPlan[]
  packs: PermanentCreditPack[]
  infrastructure: PublishedInfrastructureProduct[]
  publicationVersion: string | null
  checksum: string
  resolvedAt: number
}

interface CatalogEntry {
  product: CommercialProductDoc
  version: CommercialProductVersionDoc
  sellable: boolean
}

const CUSTOMER_CATALOG_DISPLAY_VERSION = 2
const CACHE_KEY = ["billing-customer-catalog", String(CUSTOMER_CATALOG_DISPLAY_VERSION)]
const CACHE_SECONDS = 300

let cachedLoader: (() => Promise<CustomerCatalogSnapshot>) | null = null
let cacheUnavailable = false

function presentationOrder(version: CommercialProductVersionDoc): number {
  return version.presentation?.sortOrder ?? 0
}

function currentPublishedVersion(
  product: CommercialProductDoc,
  versions: CommercialProductVersionDoc[],
): CommercialProductVersionDoc | null {
  if (product.currentVersionId) {
    const current = versions.find(
      (version) => version.id === product.currentVersionId && version.productId === product.id,
    )
    if (current?.status === "published") return current
  }
  return (
    versions
      .filter((version) => version.productId === product.id && version.status === "published")
      .sort((a, b) => b.version - a.version)[0] ?? null
  )
}

function isSellable(product: CommercialProductDoc, version: CommercialProductVersionDoc): boolean {
  return product.status === "published" && !product.retiredAt && version.status === "published"
}

function buildEntries(
  products: CommercialProductDoc[],
  versions: CommercialProductVersionDoc[],
  now: number,
  publication?: CommercialCatalogVersionDoc | null,
): CatalogEntry[] | null {
  if (publication) {
    const productById = new Map(products.map((product) => [product.id, product]))
    const versionById = new Map(versions.map((version) => [version.id, version]))
    const entries: CatalogEntry[] = []
    const seenProducts = new Set<string>()
    for (const versionId of publication.productVersionIds) {
      const version = versionById.get(versionId)
      const product = version ? productById.get(version.productId) : undefined
      if (!version || !product) return null
      if (product.status === "draft") return null
      if (version.effectiveAt > now) continue
      if (version.saleMode === "legacy_renewal_only") continue
      if (version.status !== "published") {
        // The original seed publication listed every version, including
        // archived history. It is not an offer, but it is not a corrupt
        // publication either; a current/candidate publication must be exact.
        if (publication.status === "seeded") continue
        return null
      }
      if (seenProducts.has(product.id)) return null
      seenProducts.add(product.id)
      if (version.checksum !== versionChecksum(version)) return null
      if (product.status === "archived" || product.status === "retired") {
        // A withdrawn plan stays readable so a subscriber can still see the
        // plan they hold; packs and infrastructure simply stop being offered.
        if (product.type === "subscription" && version.status === "published") {
          entries.push({ product, version, sellable: false })
        }
        continue
      }
      if (product.status !== "published" || version.status !== "published") return null
      entries.push({ product, version, sellable: isSellable(product, version) })
    }
    return entries
  }

  const entries: CatalogEntry[] = []
  for (const product of products) {
    if (product.status === "draft") continue
    const version = currentPublishedVersion(product, versions)
    if (!version) continue
    if (version.effectiveAt > now) continue
    if (version.saleMode === "legacy_renewal_only") continue
    if (version.checksum !== versionChecksum(version)) continue
    entries.push({ product, version, sellable: isSellable(product, version) })
  }
  return entries
}

export function validPublication(
  publication: CommercialCatalogVersionDoc,
  now: number,
): boolean {
  if (publication.publishedAt > now) return false
  if (publication.productVersionIds.length === 0) return false
  if (new Set(publication.productVersionIds).size !== publication.productVersionIds.length) return false
  const expected = catalogPublicationChecksum({
    version: publication.version,
    productVersionIds: publication.productVersionIds,
    priceBookVersion: publication.priceBookVersion,
    entitlementVersion: publication.entitlementVersion,
  })
  return publication.checksum === expected
}

/**
 * The publication a customer read follows. An active publication always wins;
 * before the first activation the immutable seeded publication is the live
 * set. Anything else is refused rather than guessed.
 */
export function selectCustomerPublication(
  publications: CommercialCatalogVersionDoc[],
  now: number,
): CommercialCatalogVersionDoc | null {
  const active = publications.filter((publication) => publication.status === "active")
  if (active.length > 1) return null
  if (active.length === 1) {
    return validPublication(active[0], now) ? active[0] : null
  }
  const seeded = selectNewestSeededPublication(publications)
  if (!seeded) return null
  return validPublication(seeded, now) ? seeded : null
}

function sortEntries(entries: CatalogEntry[]): CatalogEntry[] {
  return [...entries].sort((a, b) => {
    if (a.sellable !== b.sellable) return a.sellable ? -1 : 1
    const order = presentationOrder(a.version) - presentationOrder(b.version)
    if (order !== 0) return order
    return a.version.name.localeCompare(b.version.name)
  })
}

export function buildCustomerCatalogSnapshot(input: {
  products: CommercialProductDoc[]
  versions: CommercialProductVersionDoc[]
  revision: number
  publicationVersion: string | null
  now: number
  publication?: CommercialCatalogVersionDoc | null
}): CustomerCatalogSnapshot {
  if (input.publication && !validPublication(input.publication, input.now)) {
    throw new Error("Catalog publication checksum or membership is invalid.")
  }
  const entries = buildEntries(input.products, input.versions, input.now, input.publication)
  if (!entries) {
    throw new Error("Catalog publication references a missing or unpublished product.")
  }

  const plans = sortEntries(entries.filter((entry) => entry.product.type === "subscription")).map(
    (entry) => ({
      ...toSubscriptionPlan(entry.product, entry.version),
      sellable: entry.sellable,
    }),
  )

  const packs = sortEntries(entries.filter((entry) => entry.product.type === "credit_pack" && entry.sellable))
    .map((entry) => toCreditPack(entry.product, entry.version))

  const infrastructure = sortEntries(
    entries.filter((entry) => entry.product.type === "infrastructure" && entry.sellable),
  ).map((entry) => toInfrastructure(entry.product, entry.version))

  return {
    displayVersion: CUSTOMER_CATALOG_DISPLAY_VERSION,
    revision: input.revision,
    source: "db",
    plans,
    packs,
    infrastructure,
    publicationVersion: input.publicationVersion,
    checksum: catalogChecksum({ revision: input.revision, plans, packs, infrastructure }),
    resolvedAt: input.now,
  }
}

async function codeSnapshot(
  now: number,
  env: NodeJS.ProcessEnv,
): Promise<CustomerCatalogSnapshot> {
  const resolved = await resolveCommercialCatalog({
    env: { ...env, CATALOG_AUTHORITY: "code" },
    now,
  })
  return {
    displayVersion: CUSTOMER_CATALOG_DISPLAY_VERSION,
    revision: 0,
    source: "code",
    plans: resolved.plans,
    packs: resolved.packs,
    infrastructure: resolved.infrastructure,
    publicationVersion: null,
    checksum: catalogChecksum({
      revision: 0,
      plans: resolved.plans,
      packs: resolved.packs,
      infrastructure: resolved.infrastructure,
    }),
    resolvedAt: now,
  }
}

function usableStoredSnapshot(doc: CatalogSnapshotDoc | null): CustomerCatalogSnapshot | null {
  const snapshot = doc?.snapshot as unknown as CustomerCatalogSnapshot | undefined
  if (!snapshot || snapshot.source !== "db") return null
  if (snapshot.displayVersion !== CUSTOMER_CATALOG_DISPLAY_VERSION) return null
  if (!Array.isArray(snapshot.plans)) return null
  if (!Array.isArray(snapshot.packs) || !Array.isArray(snapshot.infrastructure)) return null
  const expected = catalogChecksum({
    revision: snapshot.revision,
    plans: snapshot.plans,
    packs: snapshot.packs,
    infrastructure: snapshot.infrastructure,
  })
  if (snapshot.checksum !== expected) return null
  if (doc?.checksum !== snapshot.checksum) return null
  if (doc?.publicationVersion !== snapshot.publicationVersion) return null
  return snapshot
}

/**
 * Resolve the customer catalog without the cache. It bootstraps an empty
 * database on first use, serves the last stored snapshot when its revision is
 * current, and falls back to the code catalog only when the database itself
 * cannot be read. An invalid publication throws so a withdrawn product cannot
 * reappear from the code catalog. `strict` is for checkout: a database or seed
 * failure is an error there, never a reason to sell the code fallback.
 */
export async function loadCustomerCatalogSnapshot(input: {
  store?: CatalogSeedStore
  env?: NodeJS.ProcessEnv
  now?: number
  /** Checkout must fail closed instead of selling the code fallback. */
  strict?: boolean
} = {}): Promise<CustomerCatalogSnapshot> {
  const env = input.env ?? process.env
  const now = input.now ?? Date.now()
  const strict = input.strict ?? false

  if (getCatalogSource(env) !== "db" || !isCatalogDbPublicReadEnabled(env)) {
    return codeSnapshot(now, env)
  }

  let store: CatalogSeedStore
  try {
    store = input.store ?? (await mongoCatalogSeedStore())
  } catch (error) {
    logger.warn("billing.catalog.customer", "catalog store unavailable; using code catalog", {
      message: error instanceof Error ? error.message : String(error),
    })
    if (strict) {
      throw new PublishedCatalogError("DB_UNAVAILABLE", {
        message: error instanceof Error ? error.message : String(error),
      })
    }
    return codeSnapshot(now, env)
  }

  let state: CatalogStateDoc | null = null
  try {
    state = (await store.getCatalogState?.()) ?? null
  } catch (error) {
    logger.warn("billing.catalog.customer", "catalog state read failed; using code catalog", {
      message: error instanceof Error ? error.message : String(error),
    })
    if (strict) {
      throw new PublishedCatalogError("DB_UNAVAILABLE", {
        message: error instanceof Error ? error.message : String(error),
      })
    }
    return codeSnapshot(now, env)
  }

  if (state && store.getCatalogSnapshot) {
    try {
      const stored = usableStoredSnapshot(await store.getCatalogSnapshot())
      const statePublication = state.activePublicationVersion ?? null
      if (
        stored &&
        stored.revision === state.revision &&
        (!statePublication || statePublication === stored.publicationVersion)
      ) {
        return stored
      }
    } catch (error) {
      logger.warn("billing.catalog.customer", "stored catalog snapshot read failed", {
        message: error instanceof Error ? error.message : String(error),
      })
    }
  }

  let products: CommercialProductDoc[]
  let versions: CommercialProductVersionDoc[]
  let publications: CommercialCatalogVersionDoc[]
  try {
    ;[products, versions, publications] = await Promise.all([
      store.listProducts(),
      store.listVersions(),
      store.listCatalogVersions(),
    ])
  } catch (error) {
    logger.error("billing.catalog.customer", "customer catalog read failed; using code catalog", {
      message: error instanceof Error ? error.message : String(error),
    })
    if (strict) {
      throw new PublishedCatalogError("DB_UNAVAILABLE", {
        message: error instanceof Error ? error.message : String(error),
      })
    }
    return codeSnapshot(now, env)
  }

  if (publications.length === 0) {
    try {
      await ensureCommercialCatalogSeeded(store, env, now)
      ;[products, versions, publications] = await Promise.all([
        store.listProducts(),
        store.listVersions(),
        store.listCatalogVersions(),
      ])
      state = (await store.getCatalogState?.()) ?? state
    } catch (error) {
      logger.error("billing.catalog.customer", "catalog bootstrap failed", {
        message: error instanceof Error ? error.message : String(error),
      })
      throw new PublishedCatalogError("SEED_FAILED", {
        message: error instanceof Error ? error.message : String(error),
      })
    }
  }

  if (publications.length === 0) {
    // The database is reachable but seeding produced no publication. Falling
    // back to code here could re-offer a product the database archived, so the
    // read fails closed until the publication exists.
    logger.error("billing.catalog.customer", "database has no publication")
    throw new PublishedCatalogError("NO_ACTIVE_PUBLICATION")
  }

  const publication = selectCustomerPublication(publications, now)
  if (!publication) {
    const activeCount = publications.filter((candidate) => candidate.status === "active").length
    throw new PublishedCatalogError(
      activeCount > 1 ? "MULTIPLE_ACTIVE_PUBLICATIONS" : "NO_ACTIVE_PUBLICATION",
      { publications: publications.length, active: activeCount },
    )
  }

  let snapshot: CustomerCatalogSnapshot
  try {
    snapshot = buildCustomerCatalogSnapshot({
      products,
      versions,
      publication,
      revision: state?.revision ?? 0,
      publicationVersion: publication.version,
      now,
    })
  } catch (error) {
    throw new PublishedCatalogError("PUBLICATION_MEMBERSHIP_INVALID", {
      publication: publication.version,
      message: error instanceof Error ? error.message : String(error),
    })
  }

  if (store.saveCatalogSnapshot) {
    try {
      await store.saveCatalogSnapshot({
        id: "active",
        revision: snapshot.revision,
        publicationVersion: snapshot.publicationVersion,
        checksum: snapshot.checksum,
        snapshot: snapshot as unknown as Record<string, unknown>,
        updatedAt: now,
      })
    } catch (error) {
      logger.warn("billing.catalog.customer", "stored catalog snapshot write failed", {
        message: error instanceof Error ? error.message : String(error),
      })
    }
  }
  return snapshot
}

/**
 * Cached customer read. The tag is revalidated after a catalog write and the
 * state revision invalidates the stored snapshot across instances.
 */
export async function getCustomerCatalogSnapshot(): Promise<CustomerCatalogSnapshot> {
  if (cacheUnavailable) return loadCustomerCatalogSnapshot()
  try {
    cachedLoader ??= unstable_cache(
      () => loadCustomerCatalogSnapshot(),
      CACHE_KEY,
      { tags: [CUSTOMER_CATALOG_TAG], revalidate: CACHE_SECONDS },
    )
    return await cachedLoader()
  } catch (error) {
    if (error instanceof PublishedCatalogError) throw error
    // `unstable_cache` needs a Next request store. A script, a test or a
    // direct route invocation has none, and the uncached read is still correct.
    cacheUnavailable = true
    logger.warn("billing.catalog.customer", "Next data cache unavailable; reading directly", {
      message: error instanceof Error ? error.message : String(error),
    })
    return loadCustomerCatalogSnapshot()
  }
}
