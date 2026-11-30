"use client"

import { useEffect } from "react"
import { usePathname } from "next/navigation"

import { useClientStore } from "@/lib/store/client-store"
import type { BusinessSnapshot } from "@/lib/connected-business/snapshot"

/**
 * Mounts the shared business cache for one workspace.
 *
 * The layout persists across `/business/<id>/*` client navigation, so this
 * fetches once, re-reads every three minutes, and serves every child from the
 * same snapshot. It never decides authorisation: the snapshot endpoint and the
 * page's own server gate still do that.
 */
export function BusinessDataProvider({
  businessId,
  initial,
}: {
  businessId: string
  initial?: BusinessSnapshot | null
}) {
  const pathname = usePathname() ?? ""
  const includeBuilder = pathname.includes(`/business/${businessId}/builder`)
  const hydrateBusiness = useClientStore((s) => s.hydrateBusiness)
  const fetchBusiness = useClientStore((s) => s.fetchBusiness)
  const startBusinessRefresh = useClientStore((s) => s.startBusinessRefresh)
  const stopBusinessRefresh = useClientStore((s) => s.stopBusinessRefresh)

  useEffect(() => {
    if (initial) hydrateBusiness(businessId, initial)
    void fetchBusiness(businessId, { force: !initial, includeBuilder, includeView: true })
  }, [businessId, initial, includeBuilder, hydrateBusiness, fetchBusiness])

  useEffect(() => {
    startBusinessRefresh(businessId, includeBuilder)
    return () => stopBusinessRefresh()
  }, [businessId, includeBuilder, startBusinessRefresh, stopBusinessRefresh])

  return null
}
