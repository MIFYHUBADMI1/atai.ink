"use client"

import { mutate } from "swr"
import { useClientStore } from "@/lib/store/client-store"
import { broadcastAuthEvent, clearBrowserStorage } from "@/lib/auth/session-storage"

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
  await resetClientSession({
    clearStorage: options.clearStorage === true,
    broadcast: "signed-in",
  })
  window.location.replace(destination)
}
