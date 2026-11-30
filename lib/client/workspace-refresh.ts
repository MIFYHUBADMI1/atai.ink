export const WORKSPACE_REFRESH_COOLDOWN_MS = 3 * 60 * 1000
export const WORKSPACE_REFRESH_STORAGE_PREFIX = "atai:workspace-refresh-at"

type RefreshStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">

export function refreshCooldownKey(userId?: string | null): string {
  return `${WORKSPACE_REFRESH_STORAGE_PREFIX}:${userId || "anonymous"}`
}

/** Remaining cooldown in milliseconds. Expired or malformed values are cleared. */
export function readRefreshCooldown(
  storage: RefreshStorage,
  key: string,
  now = Date.now(),
): number {
  try {
    const raw = storage.getItem(key)
    if (!raw) return 0
    const until = Number(raw)
    if (!Number.isFinite(until) || until <= now) {
      storage.removeItem(key)
      return 0
    }
    return until - now
  } catch {
    return 0
  }
}

export function writeRefreshCooldown(storage: RefreshStorage, key: string, until: number): void {
  try {
    storage.setItem(key, String(until))
  } catch {
    // A browser with storage disabled still gets the in-memory cooldown.
  }
}

export function clearRefreshCooldown(storage: RefreshStorage, key: string): void {
  try {
    storage.removeItem(key)
  } catch {
    // Nothing to clear.
  }
}

export function formatRefreshRemaining(ms: number): string {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000))
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${minutes}:${String(seconds).padStart(2, "0")}`
}
