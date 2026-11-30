"use client"

import { useEffect } from "react"
import { resetClientSession } from "@/lib/auth/session-reset"
import { broadcastAuthEvent, subscribeAuthEvents } from "@/lib/auth/session-storage"

/**
 * Keep every tab on the one session the cookie actually represents.
 *
 * A sign-in or sign-out in another tab changes the shared cookie. Without this
 * listener the old tab keeps rendering its previous account's in-memory data
 * while its background /api/me silently switches to the new user. The listener
 * resets the local caches and performs a full navigation, so the server decides
 * what the next page may show.
 */
export function SessionSync() {
  useEffect(() => {
    const unsubscribe = subscribeAuthEvents((event) => {
      if (event.type === "signed-out") {
        void resetClientSession({ clearStorage: true }).finally(() => window.location.replace("/login"))
        return
      }
      void resetClientSession({ clearStorage: true }).finally(() => window.location.replace("/dashboard"))
    })

    // OAuth completes with a server redirect, so the landing page is the only
    // place that can tell the other tabs the cookie changed.
    const url = new URL(window.location.href)
    if (url.searchParams.get("auth") === "oauth") {
      url.searchParams.delete("auth")
      window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`)
      broadcastAuthEvent("signed-in")
    }

    return unsubscribe
  }, [])

  return null
}
