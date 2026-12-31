"use client"

import { useEffect } from "react"
import { useClientStore } from "@/lib/store/client-store"

type AtaiAnalyticsWindow = Window & {
  ataiAnalytics?: { identify?: (userId: string) => void }
}

/**
 * Joins this browser's anonymous analytics visitor to the signed-in account, so
 * page views and server conversions are one journey. The snippet's queue stub
 * accepts the call before the script has loaded, and this is a no-op when the
 * publishable key is not configured.
 */
export function AtaiIdentify() {
  const userId = useClientStore((state) => state.session?.userId ?? state.session?.user?.id ?? null)

  useEffect(() => {
    if (!userId || typeof window === "undefined") return
    const analytics = (window as AtaiAnalyticsWindow).ataiAnalytics
    analytics?.identify?.(userId)
  }, [userId])

  return null
}
