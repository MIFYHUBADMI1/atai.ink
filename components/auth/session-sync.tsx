"use client"

import { useEffect } from "react"
import { resetClientSession } from "@/lib/auth/session-reset"
import { OAUTH_MARKER_COOKIE, OAUTH_MARKER_PARAM } from "@/lib/auth/oauth-landing"
import { broadcastAuthEvent, subscribeAuthEvents } from "@/lib/auth/session-storage"

function readCookie(name: string): string | null {
  for (const part of document.cookie.split(";")) {
    const separator = part.indexOf("=")
    if (separator < 0) continue
    if (part.slice(0, separator).trim() === name) return part.slice(separator + 1).trim()
  }
  return null
}

function clearCookie(name: string): void {
  document.cookie = `${name}=; Max-Age=0; path=/; SameSite=Lax`
}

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
    // place that can tell the other tabs the cookie changed. The nonce cookie
    // proves the callback set it; a crafted ?auth=oauth link cannot reset tabs.
    const url = new URL(window.location.href)
    if (url.searchParams.get("auth") === "oauth") {
      const nonce = url.searchParams.get(OAUTH_MARKER_PARAM)
      const marker = readCookie(OAUTH_MARKER_COOKIE)
      url.searchParams.delete("auth")
      url.searchParams.delete(OAUTH_MARKER_PARAM)
      window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`)
      clearCookie(OAUTH_MARKER_COOKIE)
      if (nonce && marker && nonce === marker) broadcastAuthEvent("signed-in")
    }

    return unsubscribe
  }, [])

  return null
}
