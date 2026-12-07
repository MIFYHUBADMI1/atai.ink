import "server-only"

import { randomUUID } from "node:crypto"
import type { ClientSession } from "mongodb"
import { DodoPayments } from "dodopayments"
import { AppError } from "@/lib/errors"
import { logAuditAction } from "@/lib/infrastructure/audit"
import { getDodoConfig } from "@/lib/env"
import {
  commercialCatalogSnapshotsCol,
  commercialCatalogStateCol,
  commercialCatalogVersionsCol,
  commercialProductVersionsCol,
  commercialProductsCol,
  dodoProductMappingsCol,
  ensureIndexes,
  subscriptionRecordsCol,
} from "@/lib/db/collections"
import { getMongoClient } from "@/lib/db/mongodb"
import { logger } from "@/lib/logging/logger"
import { catalogPublicationChecksum } from "./code-catalog"
import { parseDeleteInput } from "./authoring-schemas"
import { selectCustomerPublication } from "./customer-catalog"
import { revalidateCustomerCatalog } from "./revalidate"
import type {
  CatalogDodoEnvironment,
  CommercialCatalogVersionDoc,
  CommercialProductDoc,
  CommercialProductVersionDoc,
  DodoProductMappingDoc,
} from "./types"

export interface CatalogDeletionActor {
  id: string
  email?: string
}

export interface CatalogDeletionSubscription {
  id: string
  status: string
}

export interface CatalogDeletionStore {
  listProducts(): Promise<CommercialProductDoc[]>
  listVersions(): Promise<CommercialProductVersionDoc[]>
  listCatalogVersions(): Promise<CommercialCatalogVersionDoc[]>
  listMappings(): Promise<DodoProductMappingDoc[]>
  listSubscriptionsForProduct(input: {
    slug: string
    productId: string
    dodoProductIds: string[]
  }): Promise<CatalogDeletionSubscription[]>
  deleteProduct(input: {
    productId: string
    expectedUpdatedAt: number
    versionIds: string[]
    now: number
    actorId: string
    currentPublication: CommercialCatalogVersionDoc | null
    replacementPublication: CommercialCatalogVersionDoc | null
  }): Promise<"ok" | "conflict">
}

export interface DodoProductTarget {
  productId: string
  environment: CatalogDodoEnvironment
}

export interface CatalogDodoArchiver {
  archive(targets: DodoProductTarget[]): Promise<void>
  restore(targets: DodoProductTarget[]): Promise<void>
}

export interface CatalogDeleteResult {
  productId: string
  status: "deleted"
  versionsDeleted: number
  mappingsDeleted: number
  archivedDodoProductIds: string[]
  publicationVersion: string | null
}

class AbortWrite extends Error {
  constructor(readonly outcome: string) {
    super(outcome)
  }
}

function conflict(message: string): never {
  throw new AppError("CATALOG_CONFLICT", message)
}

function dodoKey(target: DodoProductTarget): string {
  return `${target.environment}:${target.productId}`
}

function clientFor(apiKey: string, environment: CatalogDodoEnvironment): DodoPayments {
  return new DodoPayments({ bearerToken: apiKey, environment })
}

async function restoreDodoProducts(targets: DodoProductTarget[]): Promise<void> {
  if (targets.length === 0) return
  const { apiKey } = getDodoConfig()
  for (const target of targets) {
    try {
      await clientFor(apiKey, target.environment).products.unarchive(target.productId)
    } catch (error) {
      logger.warn("billing.catalog.delete", "could not restore an archived Dodo product", {
        productId: target.productId,
        environment: target.environment,
        message: error instanceof Error ? error.message : String(error),
      })
    }
  }
}

async function archiveDodoProducts(targets: DodoProductTarget[]): Promise<void> {
  if (targets.length === 0) return
  const { apiKey } = getDodoConfig()
  const archived: DodoProductTarget[] = []
  try {
    for (const target of targets) {
      await clientFor(apiKey, target.environment).products.archive(target.productId)
      archived.push(target)
    }
  } catch (error) {
    await restoreDodoProducts(archived)
    if (error instanceof AppError) throw error
    throw new AppError(
      "PAYMENT_UNAVAILABLE",
      `The Dodo product could not be archived: ${error instanceof Error ? error.message : String(error)}`,
      502,
    )
  }
}

const defaultDodoArchiver: CatalogDodoArchiver = {
  archive: archiveDodoProducts,
  restore: restoreDodoProducts,
}

function buildReplacementPublication(input: {
  current: CommercialCatalogVersionDoc
  remainingVersionIds: string[]
  actorId: string
  now: number
}): CommercialCatalogVersionDoc {
  const version = `CATALOG_DELETE_${input.now}_${randomUUID().replace(/-/g, "").slice(0, 8)}`
  const productVersionIds = [...input.remainingVersionIds].sort()
  const status = input.current.status === "active" ? "active" : "seeded"
  return {
    id: version,
    version,
    status,
    productVersionIds,
    priceBookVersion: input.current.priceBookVersion,
    entitlementVersion: input.current.entitlementVersion,
    publisher: input.actorId,
    publishedAt: input.now,
    ...(status === "active"
      ? { activatedBy: input.actorId, activatedAt: input.now }
      : {}),
    supersedes: input.current.version,
    notes: "Created when a catalog product was permanently deleted.",
    checksum: catalogPublicationChecksum({
      version,
      productVersionIds,
      priceBookVersion: input.current.priceBookVersion,
      entitlementVersion: input.current.entitlementVersion,
    }),
  }
}

function dodoTargetsFor(
  versions: CommercialProductVersionDoc[],
  mappings: DodoProductMappingDoc[],
): DodoProductTarget[] {
  const targets = new Map<string, DodoProductTarget>()
  for (const mapping of mappings) {
    const target = { productId: mapping.dodoProductId, environment: mapping.environment }
    targets.set(dodoKey(target), target)
  }
  for (const version of versions) {
    if (!version.dodo) continue
    for (const productId of [
      version.dodo.monthlyProductId,
      version.dodo.annualProductId,
      version.dodo.oneTimeProductId,
    ]) {
      if (!productId) continue
      const target = { productId, environment: version.dodo.environment }
      targets.set(dodoKey(target), target)
    }
  }
  return [...targets.values()]
}

async function mongoCatalogDeletionStore(): Promise<CatalogDeletionStore> {
  const products = await commercialProductsCol()
  const versions = await commercialProductVersionsCol()
  const catalogVersions = await commercialCatalogVersionsCol()
  const mappings = await dodoProductMappingsCol()
  const state = await commercialCatalogStateCol()
  const snapshots = await commercialCatalogSnapshotsCol()
  const subscriptions = await subscriptionRecordsCol()
  await ensureIndexes()

  async function inTransaction<T extends string>(
    run: (session: ClientSession) => Promise<void>,
  ): Promise<T | null> {
    const client = await getMongoClient()
    const session = client.startSession()
    try {
      await session.withTransaction(async () => {
        await run(session)
      })
      return null
    } catch (error) {
      if (error instanceof AbortWrite) return error.outcome as T
      throw error
    } finally {
      await session.endSession()
    }
  }

  return {
    async listProducts() {
      return products.find({}).sort({ type: 1, id: 1 }).toArray()
    },
    async listVersions() {
      return versions.find({}).sort({ productId: 1, version: 1 }).toArray()
    },
    async listCatalogVersions() {
      return catalogVersions.find({}).sort({ publishedAt: -1 }).toArray()
    },
    async listMappings() {
      return mappings.find({}).sort({ productVersionId: 1, cycle: 1 }).toArray()
    },
    async listSubscriptionsForProduct(input) {
      const clauses: Record<string, unknown>[] = [
        { planId: { $in: [input.slug, input.productId] } },
        { commercialPlanId: input.slug },
        { legacyPlanId: input.slug },
      ]
      if (input.dodoProductIds.length > 0) {
        clauses.push({ dodoProductId: { $in: input.dodoProductIds } })
      }
      const rows = await subscriptions
        .find({ $or: clauses }, { projection: { id: 1, status: 1 } })
        .toArray()
      return rows.map((row) => ({ id: String(row.id), status: String(row.status) }))
    },
    async deleteProduct(input) {
      const outcome = await inTransaction<"conflict">(async (session) => {
        const deleted = await products.deleteOne(
          { id: input.productId, updatedAt: input.expectedUpdatedAt },
          { session },
        )
        if (deleted.deletedCount === 0) throw new AbortWrite("conflict")

        await versions.deleteMany({ productId: input.productId }, { session })
        if (input.versionIds.length > 0) {
          await mappings.deleteMany(
            { productVersionId: { $in: input.versionIds } },
            { session },
          )
        }

        if (input.replacementPublication && input.currentPublication) {
          await catalogVersions.updateOne(
            { version: input.currentPublication.version, status: input.currentPublication.status },
            {
              $set: {
                status: "superseded",
                supersededBy: input.actorId,
                supersededAt: input.now,
              },
            },
            { session },
          )
          await catalogVersions.insertOne(input.replacementPublication, { session })
        }

        const candidates = await catalogVersions
          .find({ status: "candidate" }, { session })
          .toArray()
        for (const candidate of candidates) {
          const remaining = candidate.productVersionIds.filter(
            (id) => !input.versionIds.includes(id),
          )
          if (remaining.length === candidate.productVersionIds.length) continue
          await catalogVersions.updateOne(
            { version: candidate.version, status: "candidate" },
            {
              $set: {
                productVersionIds: remaining,
                checksum: catalogPublicationChecksum({
                  version: candidate.version,
                  productVersionIds: remaining,
                  priceBookVersion: candidate.priceBookVersion,
                  entitlementVersion: candidate.entitlementVersion,
                }),
              },
            },
            { session },
          )
        }

        const set: Record<string, unknown> = { updatedAt: input.now }
        if (input.replacementPublication) {
          set.activePublicationVersion = input.replacementPublication.version
        }
        await state.findOneAndUpdate(
          { id: "active" },
          {
            $inc: { revision: 1 },
            $set: set,
            $setOnInsert: {
              id: "active",
              ...(input.replacementPublication ? {} : { activePublicationVersion: null }),
            },
          },
          { upsert: true, returnDocument: "after", session },
        )
        await snapshots.deleteOne({ id: "active" }, { session })
      })
      return outcome ?? "ok"
    },
  }
}

/**
 * Permanently removes a catalog product from the application catalog and
 * archives its Dodo products. A product with any live subscription is refused:
 * retire it instead so the customer keeps the terms they bought. If the live
 * publication names the product, a replacement publication is activated in the
 * same transaction so customer reads never reference a missing version.
 */
export async function deleteCatalogProduct(input: {
  productId: string
  body: unknown
  actor: CatalogDeletionActor
  store?: CatalogDeletionStore
  dodo?: CatalogDodoArchiver
  now?: number
}): Promise<CatalogDeleteResult> {
  const parsed = parseDeleteInput(input.body)
  const store = input.store ?? (await mongoCatalogDeletionStore())
  const now = input.now ?? Date.now()
  const [products, versions, publications, mappings] = await Promise.all([
    store.listProducts(),
    store.listVersions(),
    store.listCatalogVersions(),
    store.listMappings(),
  ])
  const product = products.find((candidate) => candidate.id === input.productId)
  if (!product) throw new AppError("NOT_FOUND", "Catalog product not found.", 404)
  if (product.updatedAt !== parsed.expectedUpdatedAt) {
    conflict("This product changed since you loaded it. Reload and try again.")
  }

  const productVersions = versions.filter((version) => version.productId === product.id)
  const versionIds = productVersions.map((version) => version.id)
  const productMappings = mappings.filter((mapping) =>
    versionIds.includes(mapping.productVersionId),
  )
  const dodoTargets = dodoTargetsFor(productVersions, productMappings)

  if (product.type === "subscription") {
    const subscriptions = await store.listSubscriptionsForProduct({
      slug: product.slug,
      productId: product.id,
      dodoProductIds: dodoTargets.map((target) => target.productId),
    })
    const live = subscriptions.filter((subscription) => subscription.status !== "expired")
    if (live.length > 0) {
      conflict(
        `This plan still has ${live.length} live subscription${live.length === 1 ? "" : "s"}. Retire it instead so those customers keep their terms.`,
      )
    }
  }

  const currentPublication = selectCustomerPublication(publications, now)
  if (
    !currentPublication &&
    publications.some(
      (publication) => publication.status === "active" || publication.status === "seeded",
    )
  ) {
    conflict("The live catalog publication is invalid. Repair it before deleting a product.")
  }

  let replacementPublication: CommercialCatalogVersionDoc | null = null
  if (
    currentPublication &&
    versionIds.some((id) => currentPublication.productVersionIds.includes(id))
  ) {
    const remaining = currentPublication.productVersionIds.filter(
      (id) => !versionIds.includes(id),
    )
    if (remaining.length === 0) {
      conflict("Deleting this product would leave the customer catalog with no products.")
    }
    replacementPublication = buildReplacementPublication({
      current: currentPublication,
      remainingVersionIds: remaining,
      actorId: input.actor.id,
      now,
    })
  }

  const dodo = input.dodo ?? defaultDodoArchiver
  const archived = dodoTargets.length > 0
  if (archived) await dodo.archive(dodoTargets)

  let outcome: "ok" | "conflict"
  try {
    outcome = await store.deleteProduct({
      productId: product.id,
      expectedUpdatedAt: parsed.expectedUpdatedAt,
      versionIds,
      now,
      actorId: input.actor.id,
      currentPublication,
      replacementPublication,
    })
  } catch (error) {
    if (archived) await dodo.restore(dodoTargets)
    throw error
  }
  if (outcome === "conflict") {
    if (archived) await dodo.restore(dodoTargets)
    conflict("This product changed since you loaded it. Reload and try again.")
  }

  await logAuditAction({
    adminUserId: input.actor.id,
    adminUserEmail: input.actor.email,
    action: "catalog.product.delete",
    previousValue: product.status,
    newValue: "deleted",
    result: "success",
    metadata: {
      productId: product.id,
      productType: product.type,
      slug: product.slug,
      reason: parsed.reason,
      versionsDeleted: versionIds.length,
      mappingsDeleted: productMappings.length,
      archivedDodoProductIds: dodoTargets.map((target) => target.productId),
      publicationVersion: replacementPublication?.version ?? null,
    },
  })
  if (!input.store) revalidateCustomerCatalog()

  return {
    productId: product.id,
    status: "deleted",
    versionsDeleted: versionIds.length,
    mappingsDeleted: productMappings.length,
    archivedDodoProductIds: dodoTargets.map((target) => target.productId),
    publicationVersion: replacementPublication?.version ?? null,
  }
}
