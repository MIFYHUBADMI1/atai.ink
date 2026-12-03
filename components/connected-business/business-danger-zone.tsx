"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { TriangleAlert } from "lucide-react"

import { DeleteConnectedBusinessDialog } from "@/components/connected-business/delete-business-dialog"
import { SectionCard } from "@/components/connected-business/page-ui"
import { Button } from "@/components/ui/button"
import { useClientStore } from "@/lib/store/client-store"

/**
 * The irreversible end of the settings page. It stays last and visually
 * separate: archiving is reversible, this is not.
 */
export function BusinessDangerZone({
  businessId,
  businessName,
  canDelete,
}: {
  businessId: string
  businessName: string
  canDelete: boolean
}) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  if (!canDelete) return null

  return (
    <>
      <SectionCard
        icon={TriangleAlert}
        title="Danger zone"
        description="Permanently remove this business, its applications, its people and its workspace records. This cannot be undone."
        className="border-destructive/40"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="max-w-xl text-xs leading-5 text-muted-foreground">
            Atai releases its claim on the website and revokes runtime keys. Hosting, DNS and third-party
            subscriptions are not cancelled. Billing, refund and audit records are retained.
          </p>
          <Button variant="destructive" onClick={() => setOpen(true)} className="shrink-0">
            Delete business
          </Button>
        </div>
      </SectionCard>
      <DeleteConnectedBusinessDialog
        business={{ id: businessId, name: businessName }}
        open={open}
        onOpenChange={setOpen}
        onDeleted={() => {
          void useClientStore.getState().invalidateBusinesses()
          router.push("/projects")
          router.refresh()
        }}
      />
    </>
  )
}
