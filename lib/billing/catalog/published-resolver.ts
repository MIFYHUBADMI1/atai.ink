import { AppError } from "@/lib/errors"
import { logger } from "@/lib/logging/logger"
import {
  getPermanentCreditPacks,
  type PermanentCreditPack,
  type SubscriptionPlan,
} from "@/lib/billing/config"
import { planLimitsFromEntitlement } from "@/lib/billing/plan-limits"
import { getCommercialPlans } from "@/lib/billing/entitlements/commercial-plans"
import { ALL_PLAN_ORDER, INFRASTRUCTURE_PLANS } from "@/lib/infrastructure/plans"
import {
  buildCodeCatalogSnapshot,
  catalogPublicationChecksum,
  versionChecksum,
} from "./code-catalog"
import {
  ensureCommercialCatalogSeeded,
  mongoCatalogSeedStore,
  type CatalogSeedStore,
} from "./seed"
import {
  getCatalogSource,
  isCatalogDbPublicReadEnabled,
  type CatalogSource,
} from "./source"
import type {
  CatalogInfrastructurePurchaseModel,
  CatalogInfrastructureRenewal,
  CatalogSaleMode,
  CommercialCatalogVersionDoc,
  CommercialProductDoc,
  CommercialProductVersionDoc,
} from "./types"

export type PublishedCatalogAudience = "internal" | "public"

export type PublishedCatalogErrorReason =
  | "DB_UNAVAILABLE"
  | "SEED_FAILED"
  | "NO_ACTIVE_PUBLICATION"
  | "MULTIPLE_ACTIVE_PUBLICATIONS"
  | "PUBLICATION_NOT_EFFECTIVE"
  | "PUBLICATION_CHECKSUM_INVALID"
  | "PUBLICATION_MEMBERSHIP_INVALID"
  | "NO_EFFECTIVE_PRODUCTS"
  | "VERSION_MISSING"
  | "VERSION_NOT_PUBLISHED"
  | "VERSION_CHECKSUM_INVALID"
  | "PRODUCT_MISSING"
  | "PRODUCT_NOT_PUBLISHED"
  | "PRODUCT_VERSION_MISMATCH"

/**
 * Safe external failure for a selected but unusable database catalog. The
 * reason stays server-side; the browser receives CATALOG_UNAVAILABLE and no
 * substitute prices.
 */
export class PublishedCatalogError extends AppError {
  readonly reason: PublishedCatalogErrorReason
  readonly detail?: Record<string, unknown>

  constructor(reason: PublishedCatalogErrorReason, detail?: Record<string, unknown>) {
    super("CATALOG_UNAVAILABLE")
    this.name = "PublishedCatalogError"
    this.reason = reason
    this.detail = detail
  }
}

export interface PublishedCatalogEntry {
  product: CommercialProductDoc
  version: CommercialProductVersionDoc
  /** A withdrawn subscription stays resolvable for existing subscribers. */
  sellable: boolean
}

export interface PublishedInfrastructureProduct {
  id: string
  productId: string
  versionId: string
  name: string
  description: string
  storageLabel: string
  storageBytes: number | null
  totalumInfrastructureCredits: number | null
  creditCharge: number | null
  purchaseModel: CatalogInfrastructurePurchaseModel
  durationDays: number
  renewal: CatalogInfrastructureRenewal
  saleMode: CatalogSaleMode
}

export interface CatalogDifference {
  path: string
  expected: unknown
  actual: unknown
}

export interface ResolvedCommercialCatalog {
  source: CatalogSource
  requestedSource: CatalogSource
  publicReadsEnabled: boolean
  gated: boolean
  publication: CommercialCatalogVersionDoc | null
  entries: PublishedCatalogEntry[]
  plans: SubscriptionPlan[]
  packs: PermanentCreditPack[]
  infrastructure: PublishedInfrastructureProduct[]
  shadow: {
    compared: boolean
    differences: CatalogDifference[]
  }
}

export interface ResolveCatalogOptions {
  env?: NodeJS.ProcessEnv
  now?: number
  store?: CatalogSeedStore
  audience?: PublishedCatalogAudience
}

function catalogFailure(
  reason: PublishedCatalogErrorReason,
  detail?: Record<string, unknown>,
): never {
  logger.error("billing.catalog.resolve", "published catalog validation failed", {
    reason,
    ...detail,
  })
  throw new PublishedCatalogError(reason, detail)
}

function minorToUsd(value: number | null): number {
  return value === null ? 0 : value / 100
}

function usdToMinor(value: number | null | undefined): number | null {
  return value === null || value === undefined ? null : Math.round(value * 100)
}

function annualSavingsPct(monthly: number, annual: number | null): number | null {
  if (!annual || monthly <= 0) return null
  const twelveMonths = monthly * 12
  if (twelveMonths <= annual) return null
  return Math.round(((twelveMonths - annual) / twelveMonths) * 100)
}

export function productAlias(product: CommercialProductDoc): string {
  for (const prefix of ["prod_subscription_", "prod_pack_", "prod_infra_", "prod_legacy_"]) {
    if (product.id.startsWith(prefix)) return product.id.slice(prefix.length)
  }
  return product.id
}

export function toSubscriptionPlan(
  product: CommercialProductDoc,
  version: CommercialProductVersionDoc,
): SubscriptionPlan {
  const alias = productAlias(product)
  const presentation = version.presentation
  const custom = version.saleMode === "contact"
  const free = version.saleMode === "free"
  const monthly = minorToUsd(version.priceMinor)
  const annual = version.annualPriceMinor === null ? null : minorToUsd(version.annualPriceMinor)
  const annualAvailable =
    annual !== null && version.billingIntervals.includes("annual")
  const mirrorCredits = version.credits?.monthlyGrant ?? 0
  const annualMonths = annualAvailable ? version.credits?.annualMonths ?? 12 : null
  const annualCredits = annualAvailable
    ? version.credits?.annualTotalCredits ??
      (mirrorCredits > 0 && annualMonths ? mirrorCredits * annualMonths : null)
    : null
  const annualIssuance = annualAvailable ? version.credits?.annualIssuance ?? "monthly" : null

  return {
    id: alias,
    name: version.name,
    tagline: version.tagline ?? version.description,
    priceUSD: monthly,
    mirrorCredits,
    interval: "monthly",
    active: true,
    custom: custom || undefined,
    popular: presentation?.popular,
    features: presentation?.features ?? (version.description ? [version.description] : []),
    notIncluded: presentation?.notIncluded,
    limits: planLimitsFromEntitlement(version.entitlement?.snapshot),
    dodoProductId: version.dodo?.monthlyProductId,
    purchaseState: custom ? "contact" : "available",
    availability: presentation?.availability ?? {
      agents: false,
      marketingAutomation: false,
      knowledgeBase: false,
    },
    provisionalCredits: presentation?.provisionalCredits ?? false,
    annualPriceUSD: annual,
    annualSavingsPct: annualSavingsPct(monthly, annual),
    annualCredits,
    annualMonths,
    annualIssuance,
    bonusCredits: version.credits?.bonusCredits ?? null,
    annualDodoProductId: version.dodo?.annualProductId,
    annualPurchaseState: custom
      ? "contact"
      : free || annualAvailable
        ? "available"
        : "soon",
    commercialPlanId: version.entitlement?.snapshot.commercialPlanId,
    sellable: true,
  }
}

export function toCreditPack(
  product: CommercialProductDoc,
  version: CommercialProductVersionDoc,
): PermanentCreditPack {
  const alias = productAlias(product)
  return {
    id: alias,
    credits: version.credits?.oneTimeGrant ?? 0,
    priceUSD: minorToUsd(version.priceMinor),
    label: version.name,
    popular: version.presentation?.popular,
    bonusCredits: version.credits?.bonusCredits ?? null,
    saleMode: version.saleMode,
    dodoProductId: version.dodo?.oneTimeProductId,
  }
}

export function toInfrastructure(
  product: CommercialProductDoc,
  version: CommercialProductVersionDoc,
): PublishedInfrastructureProduct {
  const alias = productAlias(product)
  const terms = version.infrastructure
  return {
    id: alias,
    productId: product.id,
    versionId: version.id,
    name: version.name,
    description: version.description,
    storageLabel: terms?.storageLabel ?? "",
    storageBytes: terms?.storageBytes ?? null,
    totalumInfrastructureCredits: terms?.totalumInfrastructureCredits ?? null,
    creditCharge: terms?.creditCharge ?? null,
    purchaseModel: terms?.purchaseModel ?? "credit_funded",
    durationDays: terms?.durationDays ?? 30,
    renewal: terms?.renewal ?? "manual",
    saleMode: version.saleMode,
  }
}

function codeInfrastructure(): PublishedInfrastructureProduct[] {
  return ALL_PLAN_ORDER.map((id) => {
    const plan = INFRASTRUCTURE_PLANS[id]
    const custom = plan.id === "enterprise"
    return {
      id: plan.id,
      productId: `prod_infra_${plan.id}`,
      versionId: `prod_infra_${plan.id}_v1`,
      name: plan.name,
      description: plan.description,
      storageLabel: plan.storageLabel,
      storageBytes: Number.isFinite(plan.storageBytes) ? plan.storageBytes : null,
      totalumInfrastructureCredits: custom ? null : plan.totalumInfrastructureCredits,
      creditCharge: plan.AtaiPrice,
      purchaseModel: "credit_funded",
      durationDays: 30,
      renewal: "manual",
      saleMode: plan.id === "testing" ? "free" : custom ? "contact" : "self_serve",
    }
  })
}

function codeEntries(now: number, env: NodeJS.ProcessEnv): PublishedCatalogEntry[] {
  const snapshot = buildCodeCatalogSnapshot({ now, env })
  const versions = new Map(snapshot.versions.map((version) => [version.id, version]))
  return snapshot.products
    .filter((product) => product.status === "published" && product.currentVersionId)
    .flatMap((product) => {
      const version = product.currentVersionId ? versions.get(product.currentVersionId) : undefined
      return version ? [{ product, version, sellable: true }] : []
    })
}

function resolveCodeCatalog(now: number, env: NodeJS.ProcessEnv): ResolvedCommercialCatalog {
  return {
    source: "code",
    requestedSource: "code",
    publicReadsEnabled: false,
    gated: false,
    publication: null,
    entries: codeEntries(now, env),
    plans: getCommercialPlans(env),
    packs: getPermanentCreditPacks(env),
    infrastructure: codeInfrastructure(),
    shadow: { compared: false, differences: [] },
  }
}

function validatePublication(
  publication: CommercialCatalogVersionDoc,
  now: number,
): void {
  if (publication.publishedAt > now) {
    catalogFailure("PUBLICATION_NOT_EFFECTIVE", {
      publication: publication.version,
      publishedAt: publication.publishedAt,
    })
  }
  const expectedChecksum = catalogPublicationChecksum({
    version: publication.version,
    productVersionIds: publication.productVersionIds,
    priceBookVersion: publication.priceBookVersion,
    entitlementVersion: publication.entitlementVersion,
  })
  if (publication.checksum !== expectedChecksum) {
    catalogFailure("PUBLICATION_CHECKSUM_INVALID", {
      publication: publication.version,
    })
  }
  if (publication.productVersionIds.length === 0) {
    catalogFailure("PUBLICATION_MEMBERSHIP_INVALID", {
      publication: publication.version,
      reason: "empty",
    })
  }
  if (new Set(publication.productVersionIds).size !== publication.productVersionIds.length) {
    catalogFailure("PUBLICATION_MEMBERSHIP_INVALID", {
      publication: publication.version,
      reason: "duplicate_version",
    })
  }
}

/**
 * Resolve one publication document against the product/version documents.
 * Exported for admin preview and activation, which must use exactly the same
 * validation and projection as the customer read path.
 */
/**
 * A database can hold more than one immutable seeded publication after the
 * seed version advances. The newest seed is the live one; an older seed is
 * history, not a second source of truth. The selection is explicit rather
 * than relying on the store's sort order.
 */
export function selectNewestSeededPublication(
  publications: CommercialCatalogVersionDoc[],
): CommercialCatalogVersionDoc | null {
  return (
    publications
      .filter((publication) => publication.status === "seeded")
      .sort(
        (a, b) => b.publishedAt - a.publishedAt || b.version.localeCompare(a.version),
      )[0] ?? null
  )
}

export function resolvePublicationCatalog(input: {
  publication: CommercialCatalogVersionDoc
  products: CommercialProductDoc[]
  versions: CommercialProductVersionDoc[]
  now: number
  requestedSource: CatalogSource
  publicReadsEnabled: boolean
  env?: NodeJS.ProcessEnv
}): ResolvedCommercialCatalog {
  const { publication, products, versions, now, requestedSource, publicReadsEnabled } = input
  validatePublication(publication, now)

  const productById = new Map(products.map((product) => [product.id, product]))
  const versionById = new Map(versions.map((version) => [version.id, version]))
  const seenProducts = new Set<string>()
  const entries: PublishedCatalogEntry[] = []

  for (const versionId of publication.productVersionIds) {
    const version = versionById.get(versionId)
    if (!version) {
      catalogFailure("VERSION_MISSING", { versionId })
    }
    if (version.status !== "published") {
      // The original seed snapshot listed every version, including archived
      // history and legacy renewal-only rows. They are records, not offers;
      // a current or candidate publication must still match exactly.
      if (publication.status === "seeded") continue
      catalogFailure("VERSION_NOT_PUBLISHED", { versionId, status: version.status })
    }
    if (version.saleMode === "legacy_renewal_only") {
      catalogFailure("PUBLICATION_MEMBERSHIP_INVALID", {
        publication: publication.version,
        versionId,
        reason: "legacy_renewal_only",
      })
    }
    if (version.checksum !== versionChecksum(version)) {
      catalogFailure("VERSION_CHECKSUM_INVALID", { versionId })
    }

    const product = productById.get(version.productId)
    if (!product) {
      catalogFailure("PRODUCT_MISSING", { versionId, productId: version.productId })
    }
    const withdrawn =
      product.status === "archived" ||
      product.status === "retired" ||
      (product.status === "published" && Boolean(product.retiredAt))
    if (product.status !== "published" && !withdrawn) {
      catalogFailure("PRODUCT_NOT_PUBLISHED", {
        productId: product.id,
        status: product.status,
      })
    }
    // An active publication is a live set and may legitimately lag a newly
    // published draft until that draft is activated. A candidate must match
    // the current version, because activation is what promotes it. A
    // withdrawn subscription is the exception: its current pointer may be an
    // unpublished draft, while the publication must carry the last published
    // version subscribers actually bought.
    if (
      publication.status === "candidate" &&
      product.currentVersionId !== version.id &&
      !withdrawn
    ) {
      catalogFailure("PRODUCT_VERSION_MISMATCH", {
        productId: product.id,
        currentVersionId: product.currentVersionId,
        publicationVersionId: version.id,
      })
    }
    if (seenProducts.has(product.id)) {
      catalogFailure("PUBLICATION_MEMBERSHIP_INVALID", {
        publication: publication.version,
        productId: product.id,
        reason: "duplicate_product",
      })
    }
    seenProducts.add(product.id)
    if (version.effectiveAt > now) continue
    if (withdrawn) {
      // A withdrawn subscription remains resolvable so its subscribers keep
      // their terms. Packs and infrastructure simply stop being offered.
      if (product.type === "subscription") {
        entries.push({ product, version, sellable: false })
      }
      continue
    }
    entries.push({ product, version, sellable: true })
  }

  if (entries.length === 0) {
    catalogFailure("NO_EFFECTIVE_PRODUCTS", { publication: publication.version })
  }

  const byPresentationOrder = (a: PublishedCatalogEntry, b: PublishedCatalogEntry) => {
    const order = (a.version.presentation?.sortOrder ?? 0) - (b.version.presentation?.sortOrder ?? 0)
    if (order !== 0) return order
    return a.version.name.localeCompare(b.version.name)
  }

  const plans = entries
    .filter((entry) => entry.product.type === "subscription")
    .sort(byPresentationOrder)
    .map((entry) => ({
      ...toSubscriptionPlan(entry.product, entry.version),
      sellable: entry.sellable,
    }))

  const packs = entries
    .filter((entry) => entry.product.type === "credit_pack" && entry.sellable)
    .map((entry) => toCreditPack(entry.product, entry.version))
    .sort((a, b) => a.priceUSD - b.priceUSD || a.id.localeCompare(b.id))

  const infrastructure = entries
    .filter((entry) => entry.product.type === "infrastructure" && entry.sellable)
    .sort(byPresentationOrder)
    .map((entry) => toInfrastructure(entry.product, entry.version))

  const differences = compareCatalogToCode({ plans, packs, infrastructure }, input.env)
  if (differences.length > 0) {
    logger.warn("billing.catalog.shadow", "published catalog differs from code catalog", {
      publication: publication.version,
      total: differences.length,
      differences: differences.slice(0, 20),
    })
  }

  return {
    source: "db",
    requestedSource,
    publicReadsEnabled,
    gated: false,
    publication,
    entries,
    plans,
    packs,
    infrastructure,
    shadow: { compared: true, differences },
  }
}

async function resolveDatabaseCatalog(
  store: CatalogSeedStore,
  now: number,
  requestedSource: CatalogSource,
  publicReadsEnabled: boolean,
  env: NodeJS.ProcessEnv,
): Promise<ResolvedCommercialCatalog> {
  let [publications, products, versions] = await Promise.all([
    store.listCatalogVersions(),
    store.listProducts(),
    store.listVersions(),
  ])

  // A fresh deployment has no catalog rows. Bootstrap the seed before failing,
  // so the database is authoritative from the first request instead of
  // silently serving the code catalog until someone runs the admin backfill.
  if (publications.length === 0) {
    await ensureCommercialCatalogSeeded(store, env, now)
    ;[publications, products, versions] = await Promise.all([
      store.listCatalogVersions(),
      store.listProducts(),
      store.listVersions(),
    ])
  }

  const active = publications.filter((publication) => publication.status === "active")
  if (active.length > 1) {
    catalogFailure("MULTIPLE_ACTIVE_PUBLICATIONS", { count: active.length })
  }

  // Before the first activation the seeded publication is the live set. It is
  // immutable seed output, so serving it cannot leak a draft candidate.
  const selected = active[0] ?? selectNewestSeededPublication(publications)
  if (!selected) {
    catalogFailure("NO_ACTIVE_PUBLICATION")
  }

  return resolvePublicationCatalog({
    publication: selected,
    products,
    versions,
    now,
    requestedSource,
    publicReadsEnabled,
    env,
  })
}

function diff(
  differences: CatalogDifference[],
  path: string,
  expected: unknown,
  actual: unknown,
): void {
  if (Object.is(expected, actual)) return
  differences.push({ path, expected, actual })
}

/**
 * Measures database-vs-code drift without changing what a customer receives.
 * The caller owns the customer output; this function only returns differences.
 */
export function compareCatalogToCode(
  input: {
    plans: readonly SubscriptionPlan[]
    packs: readonly PermanentCreditPack[]
    infrastructure: readonly PublishedInfrastructureProduct[]
  },
  env: NodeJS.ProcessEnv = process.env,
): CatalogDifference[] {
  const differences: CatalogDifference[] = []
  const codePlans = getCommercialPlans(env)

  for (const code of codePlans) {
    const plan = input.plans.find((candidate) => candidate.id === code.id)
    if (!plan) {
      diff(differences, `plans.${code.id}`, "present", "missing")
      continue
    }
    diff(differences, `plans.${code.id}.name`, code.name, plan.name)
    diff(differences, `plans.${code.id}.tagline`, code.tagline, plan.tagline)
    diff(differences, `plans.${code.id}.priceMinor`, usdToMinor(code.priceUSD), usdToMinor(plan.priceUSD))
    diff(
      differences,
      `plans.${code.id}.annualPriceMinor`,
      usdToMinor(code.annualPriceUSD),
      usdToMinor(plan.annualPriceUSD),
    )
    diff(differences, `plans.${code.id}.mirrorCredits`, code.mirrorCredits, plan.mirrorCredits)
    diff(differences, `plans.${code.id}.custom`, Boolean(code.custom), Boolean(plan.custom))
    diff(differences, `plans.${code.id}.dodoProductId`, code.dodoProductId ?? null, plan.dodoProductId ?? null)
    diff(
      differences,
      `plans.${code.id}.annualDodoProductId`,
      code.annualDodoProductId ?? null,
      plan.annualDodoProductId ?? null,
    )
    diff(differences, `plans.${code.id}.purchaseState`, code.purchaseState, plan.purchaseState)
    diff(
      differences,
      `plans.${code.id}.annualPurchaseState`,
      code.annualPurchaseState,
      plan.annualPurchaseState,
    )
  }
  for (const plan of input.plans) {
    if (!codePlans.some((code) => code.id === plan.id)) {
      diff(differences, `plans.${plan.id}`, "missing", "present")
    }
  }

  const codePacks = getPermanentCreditPacks(env)
  for (const code of codePacks) {
    const pack = input.packs.find((candidate) => candidate.id === code.id)
    if (!pack) {
      diff(differences, `packs.${code.id}`, "present", "missing")
      continue
    }
    diff(differences, `packs.${code.id}.label`, code.label, pack.label)
    diff(differences, `packs.${code.id}.credits`, code.credits, pack.credits)
    diff(differences, `packs.${code.id}.priceMinor`, usdToMinor(code.priceUSD), usdToMinor(pack.priceUSD))
    diff(differences, `packs.${code.id}.popular`, Boolean(code.popular), Boolean(pack.popular))
    diff(differences, `packs.${code.id}.saleMode`, "self_serve", pack.saleMode ?? "self_serve")
    diff(differences, `packs.${code.id}.dodoProductId`, code.dodoProductId ?? null, pack.dodoProductId ?? null)
  }
  for (const pack of input.packs) {
    if (!codePacks.some((code) => code.id === pack.id)) {
      diff(differences, `packs.${pack.id}`, "missing", "present")
    }
  }

  const codeInfra = codeInfrastructure()
  for (const code of codeInfra) {
    const item = input.infrastructure.find((candidate) => candidate.id === code.id)
    if (!item) {
      diff(differences, `infrastructure.${code.id}`, "present", "missing")
      continue
    }
    diff(differences, `infrastructure.${code.id}.name`, code.name, item.name)
    diff(differences, `infrastructure.${code.id}.storageLabel`, code.storageLabel, item.storageLabel)
    diff(differences, `infrastructure.${code.id}.storageBytes`, code.storageBytes, item.storageBytes)
    diff(
      differences,
      `infrastructure.${code.id}.totalumInfrastructureCredits`,
      code.totalumInfrastructureCredits,
      item.totalumInfrastructureCredits,
    )
    diff(differences, `infrastructure.${code.id}.creditCharge`, code.creditCharge, item.creditCharge)
    diff(differences, `infrastructure.${code.id}.purchaseModel`, code.purchaseModel, item.purchaseModel)
    diff(differences, `infrastructure.${code.id}.durationDays`, code.durationDays, item.durationDays)
    diff(differences, `infrastructure.${code.id}.renewal`, code.renewal, item.renewal)
    diff(differences, `infrastructure.${code.id}.saleMode`, code.saleMode, item.saleMode)
  }
  for (const item of input.infrastructure) {
    if (!codeInfra.some((code) => code.id === item.id)) {
      diff(differences, `infrastructure.${item.id}`, "missing", "present")
    }
  }

  return differences
}

export async function resolveCommercialCatalog(
  options: ResolveCatalogOptions = {},
): Promise<ResolvedCommercialCatalog> {
  const env = options.env ?? process.env
  const now = options.now ?? Date.now()
  const requestedSource = getCatalogSource(env)
  const publicReadsEnabled = isCatalogDbPublicReadEnabled(env)

  if (requestedSource === "code") {
    return resolveCodeCatalog(now, env)
  }

  try {
    const store = options.store ?? (await mongoCatalogSeedStore())
    return await resolveDatabaseCatalog(
      store,
      now,
      requestedSource,
      publicReadsEnabled,
      env,
    )
  } catch (error) {
    if (error instanceof PublishedCatalogError) throw error
    logger.error("billing.catalog.resolve", "database catalog unavailable", {
      source: requestedSource,
      message: error instanceof Error ? error.message : String(error),
    })
    throw new PublishedCatalogError("DB_UNAVAILABLE", { source: requestedSource })
  }
}

/** Customer-facing entry point. Requires the explicit A7.1 rollout gate. */
export async function resolvePublicCommercialCatalog(
  options: Omit<ResolveCatalogOptions, "audience"> = {},
): Promise<ResolvedCommercialCatalog> {
  return resolveCommercialCatalog({ ...options, audience: "public" })
}

/**
 * Historical lookup by product/version. It deliberately bypasses publication
 * membership so archived legacy products can still resolve the terms a
 * customer purchased. It never makes those products sellable.
 */
export async function resolveHistoricalCatalogEntry(input: {
  productId: string
  versionId?: string
  env?: NodeJS.ProcessEnv
  now?: number
  store?: CatalogSeedStore
}): Promise<PublishedCatalogEntry | null> {
  const env = input.env ?? process.env
  const now = input.now ?? Date.now()

  if (!input.store && getCatalogSource(env) === "code") {
    const snapshot = buildCodeCatalogSnapshot({ now, env })
    const product = snapshot.products.find((candidate) => candidate.id === input.productId)
    if (!product) return null
    const version = input.versionId
      ? snapshot.versions.find((candidate) => candidate.id === input.versionId && candidate.productId === product.id)
      : snapshot.versions
          .filter((candidate) => candidate.productId === product.id)
          .sort((a, b) => b.version - a.version)[0]
    return version
      ? { product, version, sellable: product.status === "published" && !product.retiredAt }
      : null
  }

  try {
    const store = input.store ?? (await mongoCatalogSeedStore())
    const [products, versions] = await Promise.all([store.listProducts(), store.listVersions()])
    const product = products.find((candidate) => candidate.id === input.productId)
    if (!product) return null
    const version = input.versionId
      ? versions.find((candidate) => candidate.id === input.versionId && candidate.productId === product.id)
      : versions
          .filter((candidate) => candidate.productId === product.id)
          .sort((a, b) => b.version - a.version)[0]
    if (!version) return null
    if (version.checksum !== versionChecksum(version)) {
      catalogFailure("VERSION_CHECKSUM_INVALID", {
        productId: input.productId,
        versionId: version.id,
      })
    }
    return {
      product,
      version,
      sellable: product.status === "published" && !product.retiredAt,
    }
  } catch (error) {
    logger.error("billing.catalog.historical", "historical catalog lookup failed", {
      message: error instanceof Error ? error.message : String(error),
    })
    throw new PublishedCatalogError("DB_UNAVAILABLE", { productId: input.productId })
  }
}
