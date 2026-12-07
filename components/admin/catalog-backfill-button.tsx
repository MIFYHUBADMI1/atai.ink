"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { useSWRConfig } from "swr"
import { RefreshCw } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"

type BackfillResponse = {
  ok?: boolean
  data?: {
    report?: {
      mode?: string
      products?: { created?: number; existing?: number }
      versions?: { created?: number; existing?: number }
      backfill?: { versionsUpdated?: number; state?: string }
    }
    revision?: number | null
  }
  error?: { message?: string }
}

/**
 * Runs the same repair as `scripts/seed-commercial-catalog.ts --apply` from
 * the admin page, so a deploy does not depend on someone remembering a CLI.
 */
export function CatalogBackfillButton() {
  const router = useRouter()
  const { mutate } = useSWRConfig()
  const [busy, setBusy] = useState(false)

  async function run() {
    setBusy(true)
    try {
      const response = await fetch("/api/admin/billing/catalog/backfill", { method: "POST" })
      const json = (await response.json()) as BackfillResponse
      if (!response.ok || !json.ok) {
        throw new Error(json.error?.message || "The catalog backfill failed.")
      }
      const report = json.data?.report
      const updated = report?.backfill?.versionsUpdated ?? 0
      const created = (report?.products?.created ?? 0) + (report?.versions?.created ?? 0)
      toast.success(
        created > 0
          ? `Catalog seeded: ${created} row(s) created, ${updated} version(s) repaired.`
          : `Catalog checked: ${updated} version(s) repaired.`,
      )
      await mutate((key) =>
        typeof key === "string" && key.startsWith("/api/admin/billing/catalog"),
      ).catch(() => undefined)
      router.refresh()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The catalog backfill failed.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <Button type="button" variant="outline" size="sm" onClick={() => void run()} disabled={busy}>
      <RefreshCw className={busy ? "size-3.5 animate-spin" : "size-3.5"} />
      {busy ? "Checking…" : "Backfill catalog"}
    </Button>
  )
}
