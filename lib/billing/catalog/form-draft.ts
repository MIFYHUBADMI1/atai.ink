import type { CatalogProductType } from "./types"

const PREFIX = "atai:admin:catalog-new-product"
export const CATALOG_NEW_TYPE_KEY = `${PREFIX}:type`
export const CATALOG_NEW_FORM_KEY = `${PREFIX}:form`

const TYPES = new Set<CatalogProductType>(["subscription", "credit_pack", "infrastructure"])

export interface CatalogFormSnapshot {
  atMs: number
  value: unknown
}

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage
  } catch {
    return null
  }
}

export function isCatalogProductType(value: unknown): value is CatalogProductType {
  return typeof value === "string" && TYPES.has(value as CatalogProductType)
}

export function readCatalogNewType(): CatalogProductType | null {
  try {
    const value = storage()?.getItem(CATALOG_NEW_TYPE_KEY)
    return isCatalogProductType(value) ? value : null
  } catch {
    return null
  }
}

export function writeCatalogNewType(type: CatalogProductType): void {
  try {
    storage()?.setItem(CATALOG_NEW_TYPE_KEY, type)
  } catch {
    // Storage is a convenience; the form still works without it.
  }
}

export function readCatalogNewForm(): CatalogFormSnapshot | null {
  try {
    const raw = storage()?.getItem(CATALOG_NEW_FORM_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as { atMs?: unknown; value?: unknown } | null
    if (!parsed || parsed.value === undefined || parsed.value === null) return null
    return {
      atMs: typeof parsed.atMs === "number" ? parsed.atMs : 0,
      value: parsed.value,
    }
  } catch {
    return null
  }
}

export function writeCatalogNewForm(value: unknown): void {
  try {
    storage()?.setItem(CATALOG_NEW_FORM_KEY, JSON.stringify({ atMs: Date.now(), value }))
  } catch {
    // Quota or private mode: a missing snapshot must not block the form.
  }
}

export function clearCatalogNewDraft(): void {
  try {
    const store = storage()
    store?.removeItem(CATALOG_NEW_TYPE_KEY)
    store?.removeItem(CATALOG_NEW_FORM_KEY)
  } catch {
    // Nothing to clean up if storage was unreachable.
  }
}
