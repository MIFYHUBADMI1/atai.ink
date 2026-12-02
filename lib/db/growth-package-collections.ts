import { getDb } from "./mongodb"
import type { Db } from "mongodb"
import type { GrowthPackageDoc, GrowthPackagePurchaseDoc } from "@/lib/types/growth-packages"

/**
 * Growth-package collections and indexes.
 *
 * Mirrors `lib/db/ads-collections.ts`: same shared client, same idempotent
 * one-shot index build, its own module so the feature can grow without touching
 * the shared registry.
 */

const globalForGrowthDb = globalThis as unknown as {
  __ataiGrowthPkgDb?: Db
  __ataiGrowthPkgIndexesPromise?: Promise<void>
  __ataiGrowthPkgIndexesReady?: boolean
  __ataiGrowthPkgIndexesRetryAt?: number
}

async function getGrowthDb(): Promise<Db> {
  if (!globalForGrowthDb.__ataiGrowthPkgDb) {
    globalForGrowthDb.__ataiGrowthPkgDb = await getDb()
  }
  return globalForGrowthDb.__ataiGrowthPkgDb
}

/** The catalogue. Prices and inclusions live here, never in the UI. */
export async function growthPackagesCol() {
  return (await getGrowthDb()).collection<GrowthPackageDoc>("growth_packages")
}

/** Purchases — the entitlement a business owns. */
export async function growthPackagePurchasesCol() {
  return (await getGrowthDb()).collection<GrowthPackagePurchaseDoc>("growth_package_purchases")
}

const GROWTH_INDEX_RETRY_COOLDOWN_MS = 60_000

export async function ensureGrowthPackageIndexes(): Promise<void> {
  if (globalForGrowthDb.__ataiGrowthPkgIndexesReady) return
  if (globalForGrowthDb.__ataiGrowthPkgIndexesPromise) return globalForGrowthDb.__ataiGrowthPkgIndexesPromise
  if (globalForGrowthDb.__ataiGrowthPkgIndexesRetryAt && Date.now() < globalForGrowthDb.__ataiGrowthPkgIndexesRetryAt) {
    return
  }

  globalForGrowthDb.__ataiGrowthPkgIndexesPromise = runEnsureGrowthPackageIndexes()
    .then(() => {
      globalForGrowthDb.__ataiGrowthPkgIndexesReady = true
    })
    .catch((error) => {
      console.error("[atai] ensureGrowthPackageIndexes: failed", error)
      globalForGrowthDb.__ataiGrowthPkgIndexesRetryAt = Date.now() + GROWTH_INDEX_RETRY_COOLDOWN_MS
    })
    .finally(() => {
      globalForGrowthDb.__ataiGrowthPkgIndexesPromise = undefined
    })
  return globalForGrowthDb.__ataiGrowthPkgIndexesPromise
}

async function runEnsureGrowthPackageIndexes(): Promise<void> {
  const db = await getGrowthDb()
  await Promise.all([
    db
      .collection("growth_packages")
      .createIndex({ active: 1, createdAt: -1 }, { name: "growth_packages_active_created" }),
    // A purchase idempotency key is unique platform-wide: the same client key
    // from a retried request returns the original purchase instead of charging.
    db
      .collection("growth_package_purchases")
      .createIndex({ idempotencyKey: 1 }, { unique: true, name: "growth_package_purchase_idempotency_unique" }),
    db
      .collection("growth_package_purchases")
      .createIndex({ businessId: 1, createdAt: -1 }, { name: "growth_package_purchase_business_created" }),
    db
      .collection("growth_package_purchases")
      .createIndex({ status: 1, expertPostState: 1 }, { name: "growth_package_purchase_fulfilment" }),
  ])
}
