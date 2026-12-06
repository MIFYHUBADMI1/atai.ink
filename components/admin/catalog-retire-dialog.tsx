"use client"

import { useEffect, useState } from "react"
import useSWR from "swr"
import { AlertTriangle, Loader2 } from "lucide-react"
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
import { jsonFetcher } from "@/lib/client/api"
import type { CatalogProductView } from "@/lib/billing/catalog/types"

type RetirePreview = {
  productId: string
  name: string
  type: string
  status: string
  source: "db" | "code"
  publication: { version: string; status: string } | null
  customerEffect: "stays_visible_unsellable" | "removed_from_sale" | "no_visible_change"
  removed: { plans: string[]; packs: string[]; infrastructure: string[] }
  unsellable: string[]
  notes: string[]
}

type PreviewResponse = { ok: boolean; data: RetirePreview; error?: { message?: string } }

function DiffList({ title, items }: { title: string; items: string[] }) {
  if (items.length === 0) return null
  return (
    <div>
      <p className="text-xs font-medium">{title}</p>
      <ul className="mt-1 space-y-1 text-xs text-muted-foreground">
        {items.map((item, index) => (
          <li key={`${item}-${index}`}>• {item}</li>
        ))}
      </ul>
    </div>
  )
}

export function CatalogRetireDialog({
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
  const preview = useSWR<PreviewResponse>(
    open && product
      ? `/api/admin/billing/catalog/${encodeURIComponent(product.id)}/retire-preview?at=${product.updatedAt}`
      : null,
    jsonFetcher,
  )

  useEffect(() => {
    if (!open) setReason("")
  }, [open])

  const data = preview.data?.data
  const tooShort = reason.trim().length < 5

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Retire {product?.name ?? "product"}?</DialogTitle>
          <DialogDescription>
            Retirement withdraws a published product from sale and keeps its versions and Dodo
            mappings.
            {product?.type === "subscription"
              ? " Existing subscribers keep the terms they bought."
              : ""}
          </DialogDescription>
        </DialogHeader>

        {preview.isLoading ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> Checking what customers see…
          </p>
        ) : preview.error || (preview.data && !preview.data.ok) ? (
          <p className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            {preview.data?.error?.message ??
              (preview.error instanceof Error
                ? preview.error.message
                : "The customer effect could not be previewed.")}
          </p>
        ) : data ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={data.source === "db" ? "outline" : "secondary"}>
                {data.source === "db" ? "Database catalog" : "Code catalog"}
              </Badge>
              {data.publication ? (
                <Badge variant="secondary">
                  {data.publication.status} publication {data.publication.version}
                </Badge>
              ) : null}
              <Badge variant={data.customerEffect === "no_visible_change" ? "secondary" : "outline"}>
                {data.customerEffect === "stays_visible_unsellable"
                  ? "Stays visible, not sellable"
                  : data.customerEffect === "removed_from_sale"
                    ? "Removed from sale"
                    : "No customer change"}
              </Badge>
            </div>
            {data.notes.map((note, index) => (
              <p key={`${note}-${index}`} className="text-sm text-muted-foreground">
                {note}
              </p>
            ))}
            <DiffList
              title="Removed from customer offers"
              items={[
                ...data.removed.plans,
                ...data.removed.packs,
                ...data.removed.infrastructure,
              ]}
            />
            <DiffList title="Stays visible to existing subscribers, no longer sellable" items={data.unsellable} />
          </div>
        ) : null}

        {error ? (
          <p className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            {error}
          </p>
        ) : null}

        <label className="block space-y-1">
          <span className="text-xs font-medium">Reason for retiring (required)</span>
          <Textarea
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            placeholder="Why is this product being withdrawn? This is recorded in the audit log."
            maxLength={500}
            rows={3}
          />
          <span className="block text-[11px] text-muted-foreground">
            At least 5 characters. The reason is stored on the product and in the audit trail.
          </span>
        </label>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
            Cancel
          </Button>
          <Button
            type="button"
            variant="destructive"
            disabled={busy || tooShort || !data || Boolean(preview.error) || preview.data?.ok === false}
            onClick={() => void onConfirm(reason.trim())}
          >
            {busy ? <Loader2 className="size-4 animate-spin" /> : null}
            {busy ? "Retiring…" : "Retire product"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
