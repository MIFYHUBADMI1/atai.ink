"use client"

import { useRouter } from "next/navigation"

import { ConnectionCard } from "@/components/existing-business/connection-card"
import type { IntakeView } from "@/lib/existing-business/view"

/** The connection card needs a refresh callback; a Server Component cannot pass
 *  one, so this thin client boundary turns it into a router refresh. */
export function ConnectionDetailsPanel({
  projectId,
  apiBase,
  connection,
  domainVerified,
  hostname,
  runtimeLink,
}: {
  projectId: string
  apiBase: string
  connection: IntakeView["connection"]
  domainVerified: boolean
  hostname?: string
  runtimeLink?: { href: string; label: string }
}) {
  const router = useRouter()

  return (
    <ConnectionCard
      projectId={projectId}
      apiBase={apiBase}
      connection={connection}
      domainVerified={domainVerified}
      hostname={hostname}
      runtimeLink={runtimeLink}
      onChanged={() => router.refresh()}
    />
  )
}
