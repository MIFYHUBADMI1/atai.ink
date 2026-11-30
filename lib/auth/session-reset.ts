"use client"

import { mutate } from "swr"
import { useClientStore } from "@/lib/store/client-store"
import { postJson } from "@/lib/client/api"
import { broadcastAuthEvent, clearBrowserStorage } from "@/lib/auth/session-storage"
import { safeNextPath } from "@/lib/auth/safe-next"

/**
 * Tear down every client-side copy of the previous account.
 *
 * `clearAll` resets the Zustand slices, invalidates in-flight store reads and
 * bumps the data epoch, which remounts the per-account SWR cache. The optional
 * storage wipe covers drafts, pending starts, tour progress and IndexedDB. A
 * full page navigation after this clears Next's router cache and component
 * timers; `clearAll` stops the store's own intervals first.
 */
export async function resetClientSession(options: {
  clearStorage?: boolean
  broadcast?: "signed-in" | "signed-out" | null
} = {}): Promise<void> {
  useClientStore.getState().clearAll()
  try {
    await mutate(() => true, undefined, { revalidate: false })
  } catch {
    /* SWR may not be mounted on the auth page; the store reset still applies. */
  }
  if (options.clearStorage) await clearBrowserStorage()
  if (options.broadcast) broadcastAuthEvent(options.broadcast)
}

/**
 * Sign out through the one server route, then wipe every client copy before
 * navigating. A failed logout must not look like a successful one.
 */
export async function signOutClient(): Promise<void> {
  try {
    await postJson("/api/auth/logout")
  } catch (error) {
    // An already-expired session is already signed out; anything else is a
    // real failure and must not be presented as a successful sign-out.
    if ((error as { status?: number }).status !== 401) throw error
  }
  await resetClientSession({ clearStorage: true, broadcast: "signed-out" })
  window.location.replace("/login")
}

/** Leave a session that the server has already ended (delete/revoke/reset). */
export async function leaveClientSession(destination = "/login"): Promise<void> {
  await resetClientSession({ clearStorage: true, broadcast: "signed-out" })
  window.location.replace(safeNextPath(destination, "/login"))
}

/**
 * Finish a sign-in with a full document navigation.
 *
 * `router.push` keeps Next's client router cache and mounted components alive,
 * which is exactly how a previous account's RSC payload or interval can
 * survive into the new session. A full navigation starts every provider,
 * cache and timer from zero.
 */
export async function finishSignIn(
  destination: string,
  options: { clearStorage?: boolean } = {},
): Promise<void> {
  // A sign-in can replace an account even when the in-memory session was null
  // (expired tab, cleared store, OAuth round-trip). Always wipe the previous
  // account's drafts, pending starts and caches; the option is kept for
  // callers but must not weaken isolation.
  void options
  await resetClientSession({
    clearStorage: true,
    broadcast: "signed-in",
  })
  window.location.replace(safeNextPath(destination, "/dashboard"))
}
