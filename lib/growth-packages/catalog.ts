import "server-only"

/**
 * The growth-package catalogue.
 *
 * Every price and inclusion is admin data in Mongo — the same control the
 * promotional ad packages have (`lib/marketing/ads/pricing.ts`). Nothing here
 * reads a constant for money: `SEED` is only what an empty collection starts
 * with, and the admin may change or deactivate every row.
 */

import { ObjectId } from "mongodb"

import { cryptoId } from "@/lib/store/store"
import { ensureGrowthPackageIndexes, growthPackagesCol } from "@/lib/db/growth-package-collections"
import { AppError } from "@/lib/errors"
import type { GrowthPackageDoc, GrowthPackageKind } from "@/lib/types/growth-packages"
import { GROWTH_PACKAGE_KINDS } from "@/lib/types/growth-packages"

type SeedRow = Omit<GrowthPackageDoc, "_id" | "id" | "createdAt" | "updatedAt">

const SEED: SeedRow[] = [
  {
    kind: "seo_visibility",
    name: "SEO & Visibility Package",
    description:
      "Five posts you write in the Atai Blog Studio and submit for review, plus one research-backed article written by the Atai team.",
    creditsPrice: 12_000,
    blogPostCredits: 5,
    seoOptimisations: 2,
    visibilityLiftPercent: 40,
    durationDays: 30,
    expertPostIncluded: true,
    expertPostSlaDays: 2,
    active: true,
  },
]

export const GROWTH_PACKAGE_BOUNDS = {
  name: 80,
  description: 800,
  creditsPrice: [1, 1_000_000] as const,
  blogPostCredits: [0, 50] as const,
  seoOptimisations: [0, 20] as const,
  visibilityLiftPercent: [0, 100] as const,
  durationDays: [1, 365] as const,
  expertPostSlaDays: [0, 30] as const,
}

function bounded(value: string | undefined, max: number): string {
  return (value ?? "").trim().slice(0, max)
}

/**
 * Money and counts are refused when out of range, never silently clamped: an
 * admin who types 0 for a price must see that it was rejected, not discover a
 * package selling for one credit.
 */
function intInRange(value: number | undefined, min: number, max: number): number | null {
  if (typeof value !== "number" || !Number.isInteger(value)) return null
  if (value < min || value > max) return null
  return value
}

export function isGrowthPackageKind(value: unknown): value is GrowthPackageKind {
  return typeof value === "string" && (GROWTH_PACKAGE_KINDS as readonly string[]).includes(value)
}

export async function listGrowthPackages(opts: { includeInactive?: boolean } = {}): Promise<GrowthPackageDoc[]> {
  await ensureGrowthPackageIndexes()
  await seedGrowthPackagesIfEmpty()
  const filter = opts.includeInactive ? {} : { active: true }
  return (await (await growthPackagesCol())
    .find(filter)
    .sort({ creditsPrice: 1 })
    .limit(50)
    .toArray()) as unknown as GrowthPackageDoc[]
}

export async function getGrowthPackage(id: string): Promise<GrowthPackageDoc | null> {
  await ensureGrowthPackageIndexes()
  return (await (await growthPackagesCol()).findOne({ id })) as GrowthPackageDoc | null
}

/** The active package of a kind, if one exists. A kind may be unavailable
 *  (every row deactivated), which is a refusal, not an error. */
export async function activeGrowthPackage(kind: GrowthPackageKind): Promise<GrowthPackageDoc | null> {
  const packages = await listGrowthPackages()
  return packages.find((pkg) => pkg.kind === kind) ?? null
}

export interface GrowthPackageInput {
  id?: string
  kind: GrowthPackageKind
  name: string
  description?: string
  creditsPrice: number
  blogPostCredits: number
  seoOptimisations?: number
  visibilityLiftPercent?: number
  durationDays?: number
  expertPostIncluded?: boolean
  expertPostSlaDays?: number
  active?: boolean
}

export interface NormalizedPackageInput {
  kind: GrowthPackageKind
  name: string
  description: string
  creditsPrice: number
  blogPostCredits: number
  seoOptimisations: number
  visibilityLiftPercent: number
  durationDays: number
  expertPostIncluded: boolean
  expertPostSlaDays: number
  active: boolean
}

/**
 * The rules a package must satisfy, pure so they can be tested without a
 * database. The expert-post window and the expert-post flag are one decision:
 * a window with nothing to deliver, or a deliverable with no window, is both a
 * promise nobody can keep.
 */
export function normalizePackageInput(input: GrowthPackageInput):
  | { ok: true; value: NormalizedPackageInput }
  | { ok: false; message: string } {
  const B = GROWTH_PACKAGE_BOUNDS
  if (!isGrowthPackageKind(input.kind)) return { ok: false, message: "Unknown package type." }

  const name = bounded(input.name, B.name)
  const creditsPrice = intInRange(input.creditsPrice, B.creditsPrice[0], B.creditsPrice[1])
  const blogPostCredits = intInRange(input.blogPostCredits, B.blogPostCredits[0], B.blogPostCredits[1])
  // An older row predates these inclusions; it reads as "none" rather than
  // failing to save because the admin left the new fields alone.
  const seoOptimisations = intInRange(
    input.seoOptimisations ?? 0,
    B.seoOptimisations[0],
    B.seoOptimisations[1],
  )
  const visibilityLiftPercent = intInRange(
    input.visibilityLiftPercent ?? 0,
    B.visibilityLiftPercent[0],
    B.visibilityLiftPercent[1],
  )
  // A package saved before the promotion window existed keeps a sensible
  // default rather than failing to save because the admin left the field alone.
  const durationDays = intInRange(input.durationDays ?? 30, B.durationDays[0], B.durationDays[1])
  const expertPostIncluded = input.expertPostIncluded !== false
  const expertPostSlaDays = intInRange(
    input.expertPostSlaDays ?? 2,
    B.expertPostSlaDays[0],
    B.expertPostSlaDays[1],
  )
  if (
    !name ||
    creditsPrice == null ||
    blogPostCredits == null ||
    seoOptimisations == null ||
    visibilityLiftPercent == null ||
    durationDays == null ||
    expertPostSlaDays == null
  ) {
    return { ok: false, message: "Check the package fields." }
  }
  if (expertPostIncluded && expertPostSlaDays === 0) {
    return { ok: false, message: "An expert post needs a delivery window in business days." }
  }
  if (!expertPostIncluded && expertPostSlaDays !== 0) {
    return { ok: false, message: "A package without an expert post cannot carry a delivery window." }
  }

  return {
    ok: true,
    value: {
      kind: input.kind,
      name,
      description: bounded(input.description, B.description),
      creditsPrice,
      blogPostCredits,
      seoOptimisations,
      visibilityLiftPercent,
      durationDays,
      expertPostIncluded,
      expertPostSlaDays,
      active: input.active !== false,
    },
  }
}

export async function upsertGrowthPackage(input: GrowthPackageInput): Promise<GrowthPackageDoc> {
  await ensureGrowthPackageIndexes()
  const normalized = normalizePackageInput(input)
  if (!normalized.ok) throw new AppError("VALIDATION", normalized.message, 422)
  const {
    name,
    description,
    creditsPrice,
    blogPostCredits,
    seoOptimisations,
    visibilityLiftPercent,
    durationDays,
    expertPostIncluded,
    expertPostSlaDays,
    active,
  } = normalized.value

  const now = Date.now()
  const col = await growthPackagesCol()

  if (input.id) {
    const updated = (await col.findOneAndUpdate(
      { id: input.id },
      {
        $set: {
          kind: input.kind,
          name,
          description,
          creditsPrice,
          blogPostCredits,
          seoOptimisations,
          visibilityLiftPercent,
          durationDays,
          expertPostIncluded,
          expertPostSlaDays,
          active,
          updatedAt: now,
        },
      },
      { returnDocument: "after" },
    )) as GrowthPackageDoc | null
    if (!updated) throw new AppError("NOT_FOUND", "That package was not found.", 404)
    return updated
  }

  const doc: GrowthPackageDoc = {
    _id: new ObjectId(),
    id: `gpk_${cryptoId()}`,
    kind: input.kind,
    name,
    description,
    creditsPrice,
    blogPostCredits,
    seoOptimisations,
    visibilityLiftPercent,
    durationDays,
    expertPostIncluded,
    expertPostSlaDays,
    active,
    createdAt: now,
    updatedAt: now,
  }
  await col.insertOne(doc as never)
  return doc
}

async function seedGrowthPackagesIfEmpty(): Promise<void> {
  const col = await growthPackagesCol()
  const count = await col.countDocuments({}, { limit: 1 })
  if (count > 0) return
  const now = Date.now()
  await col.insertMany(
    SEED.map((row) => ({
      _id: new ObjectId(),
      id: `gpk_${cryptoId()}`,
      ...row,
      createdAt: now,
      updatedAt: now,
    })) as never[],
  )
}
