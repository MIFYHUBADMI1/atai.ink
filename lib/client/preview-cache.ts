/**
 * The last capture of a page, kept for the tab.
 *
 * A capture costs a provider call and takes a moment, so switching from the
 * screenshot back to the live page and returning must show the same picture
 * again — not take a second one. The server caches the capture too; this keeps
 * the browser from even asking, and survives a remount of the card.
 */

/** Matches the server-side capture cache (6 hours). */
export const PREVIEW_CACHE_TTL_MS = 6 * 60 * 60 * 1000

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">

function defaultStore(): Store | null {
  try {
    return typeof window !== "undefined" ? window.sessionStorage : null
  } catch {
    return null
  }
}

/** One key per preview endpoint (a business) and page, so two never mix. */
export function previewCacheKey(endpoint: string, path: string): string {
  return `atai:site-preview:${endpoint}:${path}`
}

export function readPreviewShot(key: string, store: Store | null = defaultStore(), now = Date.now()): string | null {
  if (!store) return null
  let raw: string | null = null
  try {
    raw = store.getItem(key)
  } catch {
    return null
  }
  if (!raw) return null

  let parsed: { imageUrl?: unknown; capturedAt?: unknown }
  try {
    parsed = JSON.parse(raw) as { imageUrl?: unknown; capturedAt?: unknown }
  } catch {
    clearPreviewShot(key, store)
    return null
  }

  if (typeof parsed.imageUrl !== "string" || typeof parsed.capturedAt !== "number") {
    clearPreviewShot(key, store)
    return null
  }
  if (now - parsed.capturedAt > PREVIEW_CACHE_TTL_MS) {
    clearPreviewShot(key, store)
    return null
  }
  return parsed.imageUrl
}

export function writePreviewShot(key: string, imageUrl: string, store: Store | null = defaultStore(), now = Date.now()): void {
  if (!store) return
  try {
    store.setItem(key, JSON.stringify({ imageUrl, capturedAt: now }))
  } catch {
    // A full or unavailable storage must not break the preview.
  }
}

export function clearPreviewShot(key: string, store: Store | null = defaultStore()): void {
  if (!store) return
  try {
    store.removeItem(key)
  } catch {
    // Nothing to do: the server cache still guards against a re-capture.
  }
}
