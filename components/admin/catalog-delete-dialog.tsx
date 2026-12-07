"use client"

import { useEffect, useState } from "react"
import { AlertTriangle, Loader2, Trash2 } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Textarea } from "@/components/ui/textarea"
import type { CatalogProductView } from "@/lib/billing/catalog/types"

const TYPE_LABEL: Record<CatalogProductView["type"], string> = {
  subscription: "Subscription plan",
  credit_pack: "Credit pack",
  infrastructure: "Infrastructure product",
}

export function CatalogDeleteDialog({
  product,
  open,
  busy,
  error,
  onOpenChange,
  onConfirm,
}: {
  product: CatalogProductView | null
  open: boolean
  busy: boolean
  error?: string | null
  onOpenChange: (open: boolean) => void
  onConfirm: (reason: string) => Promise<void>
}) {
  const [reason, setReason] = useState("")

  useEffect(() => {
    if (!open) setReason("")
  }, [open])

  const tooShort = reason.trim().length < 5

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Delete {product?.name ?? "product"} permanently?</DialogTitle>
          <DialogDescription>
            This removes the product and every version from the Atai catalog. Its Dodo products
            are archived in Dodo Payments (Dodo has no hard-delete API), so they can no longer be
            sold. This cannot be undone.
          </DialogDescription>
        </DialogHeader>

        <div className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
          <p className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <span>
              {product?.type === "subscription"
                ? "A plan with any live subscription is refused. Retire it instead so those customers keep the terms they bought."
                : "Remove this only if it is no longer needed or supported."}
            </span>
          </p>
        </div>

        {product ? (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Badge variant="outline">{TYPE_LABEL[product.type]}</Badge>
            <Badge variant="secondary">{product.status}</Badge>
            <span className="font-mono text-muted-foreground">{product.id}</span>
          </div>
        ) : null}

        <label className="block space-y-1">
          <span className="text-xs font-medium">Reason for deleting (required)</span>
          <Textarea
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            placeholder="Why is this product being deleted? This is recorded in the audit log."
            maxLength={500}
            rows={3}
          />
          <span className="block text-[11px] text-muted-foreground">
            At least 5 characters. The reason is stored in the audit trail.
          </span>
        </label>

        {error ? (
          <p className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            {error}
          </p>
        ) : null}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
            Cancel
          </Button>
          <Button
            type="button"
            variant="destructive"
            disabled={busy || tooShort}
            onClick={() => void onConfirm(reason.trim())}
          >
            {busy ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />}
            {busy ? "Deleting…" : "Delete permanently"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
