/**
 * Browser-side session isolation primitives.
 *
 * The server cookie decides who is signed in. These helpers only make sure a
 * browser does not keep a previous account's memory, storage or caches after
 * that cookie changes. They never decide authorisation.
 */

export const LAST_USER_KEY = "atai:last-user"
export const AUTH_EVENT_KEY = "atai:auth-event"

export type AuthEvent = {
  type: "signed-in" | "signed-out"
  at: number
  nonce: string
}

export function readLastUserId(): string | null {
  if (typeof window === "undefined") return null
  try {
    return localStorage.getItem(LAST_USER_KEY)
  } catch {
    return null
  }
}

export function writeLastUserId(userId: string | null): void {
  if (typeof window === "undefined") return
  try {
    if (userId) localStorage.setItem(LAST_USER_KEY, userId)
    else localStorage.removeItem(LAST_USER_KEY)
  } catch {
    /* Storage can be disabled; the in-memory reset still applies. */
  }
}

/**
 * Remove every browser store that can carry account data. IndexedDB and the
 * Cache API are included because a previous account may have written drafts or
 * cached API responses there; `Clear-Site-Data` is sent by logout as well, but
 * this path also covers browsers that ignore it.
 */
export async function clearBrowserStorage(): Promise<void> {
  if (typeof window === "undefined") return
  try {
    sessionStorage.clear()
  } catch {
    /* Storage can be disabled. */
  }
  try {
    localStorage.clear()
  } catch {
    /* Storage can be disabled. */
  }
  try {
    if (typeof indexedDB !== "undefined") {
      const known = new Set<string>(["atai-credit-requests"])
      if (typeof indexedDB.databases === "function") {
        try {
          for (const database of await indexedDB.databases()) {
            if (database.name) known.add(database.name)
          }
        } catch {
          /* databases() is not available in every browser. */
        }
      }
      await Promise.all(
        [...known].map(
          (name) =>
            new Promise<void>((resolve) => {
              const request = indexedDB.deleteDatabase(name)
              request.onsuccess = () => resolve()
              request.onerror = () => resolve()
              request.onblocked = () => resolve()
            }),
        ),
      )
    }
  } catch {
    /* IndexedDB can be unavailable or blocked. */
  }
  try {
    if (typeof caches !== "undefined") {
      const keys = await caches.keys()
      await Promise.all(keys.map((key) => caches.delete(key)))
    }
  } catch {
    /* Cache Storage can be unavailable. */
  }
}

/** Notify other tabs. A storage event is delivered to every tab except this one. */
export function broadcastAuthEvent(type: AuthEvent["type"]): void {
  if (typeof window === "undefined") return
  try {
    const event: AuthEvent = {
      type,
      at: Date.now(),
      nonce: typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    }
    localStorage.setItem(AUTH_EVENT_KEY, JSON.stringify(event))
  } catch {
    /* Storage can be disabled; the current tab still resets itself. */
  }
}

export function subscribeAuthEvents(handler: (event: AuthEvent) => void): () => void {
  if (typeof window === "undefined") return () => {}
  const listener = (event: StorageEvent) => {
    if (event.key !== AUTH_EVENT_KEY || !event.newValue) return
    try {
      const parsed = JSON.parse(event.newValue) as AuthEvent
      if (parsed.type === "signed-in" || parsed.type === "signed-out") handler(parsed)
    } catch {
      /* Ignore malformed events from another tab. */
    }
  }
  window.addEventListener("storage", listener)
  return () => window.removeEventListener("storage", listener)
}
