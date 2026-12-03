"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Archive, Loader2 } from "lucide-react"
import { toast } from "sonner"

import { SectionCard } from "@/components/connected-business/page-ui"
import { Button } from "@/components/ui/button"
import { deleteJson, postJson } from "@/lib/client/api"
import { useClientStore } from "@/lib/store/client-store"

/**
 * Archive is a reversible state change, not a deletion. It is kept separate
 * from the danger zone so "stop writing for now" never sits beside "remove".
 */
export function BusinessLifecycleSettings({
  businessId,
  archived,
  canManage,
}: {
  businessId: string
  archived: boolean
  canManage: boolean
}) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [confirming, setConfirming] = useState(false)

  async function archive() {
    setBusy(true)
    try {
      await deleteJson(`/api/businesses/${businessId}`)
      toast.success("Business archived")
      void useClientStore.getState().invalidateBusinesses()
      router.push("/projects")
      router.refresh()
    } catch (error) {
      toast.error((error as Error).message || "Could not archive the business")
    } finally {
      setBusy(false)
      setConfirming(false)
    }
  }

  async function restore() {
    setBusy(true)
    try {
      await postJson(`/api/businesses/${businessId}/restore`)
      toast.success("Business restored")
      void useClientStore.getState().invalidateBusinesses()
      router.refresh()
    } catch (error) {
      toast.error((error as Error).message || "Could not restore the business")
    } finally {
      setBusy(false)
    }
  }

  return (
    <SectionCard
      icon={Archive}
      title={archived ? "Archived" : "Lifecycle"}
      description={
        archived
          ? "This business is read-only until you restore it. Its applications, people and records are all still here."
          : "Archiving stops every write to this business. Its applications, people and records are kept, and you can restore it later."
      }
    >
      {!canManage ? (
        <p className="text-xs leading-5 text-muted-foreground">
          Only an owner or admin can archive or restore this business.
        </p>
      ) : archived ? (
        <Button variant="outline" onClick={() => void restore()} disabled={busy}>
          {busy ? <Loader2 className="size-4 animate-spin" /> : null}
          Restore business
        </Button>
      ) : confirming ? (
        <div className="flex flex-wrap gap-2">
          <Button variant="destructive" onClick={() => void archive()} disabled={busy}>
            {busy ? <Loader2 className="size-4 animate-spin" /> : null}
            Yes, archive
          </Button>
          <Button variant="outline" onClick={() => setConfirming(false)} disabled={busy}>
            Cancel
          </Button>
        </div>
      ) : (
        <Button variant="outline" onClick={() => setConfirming(true)}>
          Archive business
        </Button>
      )}
    </SectionCard>
  )
}
