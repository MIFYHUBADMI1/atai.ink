"use client"

import { useMemo, type ReactNode } from "react"
import { SWRConfig } from "swr"
import { selectDataEpoch, useClientStore } from "@/lib/store/client-store"

/**
 * Give every signed-in account its own SWR cache.
 *
 * SWR's default cache is process-wide. A request started for Account A can
 * resolve after Account B signs in and write A's payload under a URL key B also
 * reads. A new Map per data epoch keeps that late response in the old cache, so
 * the next account starts with no keys from the previous one.
 */
export function SessionScopedSWR({ children }: { children: ReactNode }) {
  const epoch = useClientStore(selectDataEpoch)
  const cache = useMemo(() => {
    // The epoch is the dependency even though the value itself is not read:
    // a reset must allocate a new Map, not keep the previous account's keys.
    void epoch
    return new Map()
  }, [epoch])

  // SWRConfig only reads `provider` once per mount, so the key must change
  // when the user-scoped data is discarded. The key is deliberately not the
  // user id: the first `/api/me` hydration must not remount the whole app.
  return (
    <SWRConfig key={epoch} value={{ provider: () => cache }}>
      {children}
    </SWRConfig>
  )
}
