"use client"

import { useRouter } from "next/navigation"
import { useEffect } from "react"

/** The one refresh driver for the business workspace.
 *
 * Every business page is a Server Component, so the database remains the single
 * source of truth. A client-side store would be a second copy that can disagree
 * with the server and would still need the same authorisation. `router.refresh`
 * re-runs the server tree and keeps the current UI visible until the new RSC
 * payload arrives, so a background sync never blanks the page.
 */
export const BUSINESS_REFRESH_INTERVAL_MS = 180_000

export function BusinessAutoRefresh({ intervalMs = BUSINESS_REFRESH_INTERVAL_MS }: { intervalMs?: number }) {
  const router = useRouter()

  useEffect(() => {
    const timer = setInterval(() => router.refresh(), intervalMs)
    return () => clearInterval(timer)
  }, [router, intervalMs])

  return null
}
