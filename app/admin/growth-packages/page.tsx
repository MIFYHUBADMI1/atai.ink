"use client"

import { useState } from "react"
import Link from "next/link"
import useSWR from "swr"
import { CalendarClock, Loader2, PackageCheck, Save } from "lucide-react"
import { toast } from "sonner"

import { AdminNav } from "@/components/admin-nav"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { jsonFetcher, patchJson, postJson } from "@/lib/client/api"
import type { ExpertPostState } from "@/lib/types/growth-packages"

/**
 * Admin: prices and inclusions for the growth packages, plus the expert-post
 * queue. Every number on the customer surface comes from here.
 */

type PackageRow = {
  id: string
  kind: "seo_visibility"
  name: string
  description: string
  creditsPrice: number
  blogPostCredits: number
  seoOptimisations: number
  visibilityLiftPercent: number
  durationDays: number
  expertPostIncluded: boolean
  expertPostSlaDays: number
  active: boolean
}

type PurchaseRow = {
  id: string
  packageName: string
  creditsPrice: number
  blogPostCredits: number
  blogPostCreditsUsed: number
  expertPostState: ExpertPostState
  expertPostDueAt: number | null
  chargedAt: number
}

type Payload = { packages: PackageRow[]; expertPostQueue: PurchaseRow[] }

const STATE_LABELS: Record<ExpertPostState, string> = {
  queued: "Queued",
  in_progress: "In progress",
  delivered: "Delivered",
  cancelled: "Cancelled",
}

function dueLabel(ms: number | null): string {
  if (!ms) return "—"
  const days = Math.ceil((ms - Date.now()) / (24 * 60 * 60 * 1000))
  const date = new Date(ms).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })
  if (days < 0) return `${date} · ${Math.abs(days)}d overdue`
  return `${date} · ${days === 0 ? "today" : `${days}d left`}`
}

export default function AdminGrowthPackagesPage() {
  const { data, mutate, isLoading } = useSWR<Payload>("/api/admin/growth-packages", jsonFetcher)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)

  const packages = data?.packages ?? []
  const queue = data?.expertPostQueue ?? []

  async function save(input: Omit<PackageRow, "id"> & { id?: string }) {
    setError(null)
    setBusy(input.id ?? "new")
    try {
      await postJson("/api/admin/growth-packages", input)
      await mutate()
      toast.success("Package saved.")
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save the package.")
    } finally {
      setBusy(null)
    }
  }

  async function act(purchaseId: string, body: Record<string, unknown>) {
    setError(null)
    setBusy(purchaseId)
    try {
      await patchJson(`/api/admin/growth-packages/purchases/${purchaseId}`, body)
      await mutate()
    } catch (e) {
      setError(e instanceof Error ? e.message : "That action did not go through.")
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="min-h-svh bg-background">
      <AdminNav />
      <main className="mx-auto w-full max-w-5xl space-y-8 px-4 py-8 sm:px-6">
        <header>
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">Growth</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">Growth packages</h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
            Prices and inclusions are controlled here, in Atai Credits. A purchase is charged through the credits
            ledger and is what grants the buyer blog post credits and the expert post.
          </p>
        </header>

        {error ? (
          <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
            {error}
          </p>
        ) : null}

        <section className="space-y-3">
          <h2 className="text-sm font-semibold">Catalogue</h2>
          {isLoading ? <p className="text-sm text-muted-foreground">Loading packages…</p> : null}
          {packages.map((pkg) => (
            <PackageEditor key={pkg.id} pkg={pkg} busy={busy === pkg.id} onSave={save} />
          ))}
          {!isLoading && packages.length === 0 ? (
            <p className="text-sm text-muted-foreground">No package yet — one is created below.</p>
          ) : null}
          <PackageEditor busy={busy === "new"} onSave={save} />
        </section>

        <section className="space-y-3">
          <h2 className="text-sm font-semibold">Expert posts owed ({queue.length})</h2>
          <p className="text-sm text-muted-foreground">
            Every purchase that includes an expert-written article, oldest due date first. Marking it delivered records
            the date on the purchase; the founder sees the state on their package card.
          </p>
          {queue.length === 0 ? (
            <p className="rounded-xl border border-border bg-card px-4 py-6 text-sm text-muted-foreground">
              Nothing queued. A new purchase appears here the moment it is paid.
            </p>
          ) : (
            <ul className="space-y-2">
              {queue.map((purchase) => (
                <li key={purchase.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-4">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{purchase.packageName}</p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1">
                        <CalendarClock className="size-3.5" aria-hidden />
                        {dueLabel(purchase.expertPostDueAt)}
                      </span>
                      <span>· {STATE_LABELS[purchase.expertPostState]}</span>
                      <span>· bought {new Date(purchase.chargedAt).toLocaleDateString("en-GB")}</span>
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {purchase.expertPostState === "queued" ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={busy === purchase.id}
                        onClick={() => void act(purchase.id, { action: "expert_post", state: "in_progress" })}
                      >
                        Start
                      </Button>
                    ) : null}
                    <Button
                      type="button"
                      size="sm"
                      disabled={busy === purchase.id}
                      onClick={() => void act(purchase.id, { action: "expert_post", state: "delivered" })}
                    >
                      {busy === purchase.id ? (
                        <Loader2 className="mr-1 size-3.5 animate-spin" aria-hidden />
                      ) : (
                        <PackageCheck className="mr-1 size-3.5" aria-hidden />
                      )}
                      Mark delivered
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <p className="text-xs text-muted-foreground">
          Advertising packages are priced separately at{" "}
          <Link href="/admin/ads/packages" className="text-primary hover:underline">
            promotional packages
          </Link>
          .
        </p>
      </main>
    </div>
  )
}

function PackageEditor({
  pkg,
  busy,
  onSave,
}: {
  pkg?: PackageRow
  busy: boolean
  onSave: (input: Omit<PackageRow, "id"> & { id?: string }) => Promise<void>
}) {
  const [form, setForm] = useState({
    kind: "seo_visibility" as const,
    name: pkg?.name ?? "",
    description: pkg?.description ?? "",
    creditsPrice: pkg?.creditsPrice ?? 12_000,
    blogPostCredits: pkg?.blogPostCredits ?? 5,
    seoOptimisations: pkg?.seoOptimisations ?? 2,
    visibilityLiftPercent: pkg?.visibilityLiftPercent ?? 40,
    durationDays: pkg?.durationDays ?? 30,
    expertPostIncluded: pkg?.expertPostIncluded ?? true,
    expertPostSlaDays: pkg?.expertPostSlaDays ?? 2,
    active: pkg?.active ?? true,
  })

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        void onSave({ ...form, id: pkg?.id })
      }}
      className="rounded-xl border border-border bg-card p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium">{pkg ? pkg.name : "Create a package"}</p>
        <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
          {pkg ? (pkg.active ? "Active" : "Inactive") : "New"}
        </span>
      </div>

      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5 sm:col-span-2">
          <Label htmlFor={`name-${pkg?.id ?? "new"}`}>Name</Label>
          <Input
            id={`name-${pkg?.id ?? "new"}`}
            value={form.name}
            onChange={(event) => setForm({ ...form, name: event.target.value })}
            maxLength={80}
            required
          />
        </div>
        <div className="flex flex-col gap-1.5 sm:col-span-2">
          <Label htmlFor={`desc-${pkg?.id ?? "new"}`}>What the buyer gets</Label>
          <Textarea
            id={`desc-${pkg?.id ?? "new"}`}
            value={form.description}
            onChange={(event) => setForm({ ...form, description: event.target.value })}
            rows={2}
            maxLength={800}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`price-${pkg?.id ?? "new"}`}>Price (Atai Credits)</Label>
          <Input
            id={`price-${pkg?.id ?? "new"}`}
            type="number"
            min={1}
            value={form.creditsPrice}
            onChange={(event) => setForm({ ...form, creditsPrice: Number(event.target.value) })}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`posts-${pkg?.id ?? "new"}`}>Blog post credits</Label>
          <Input
            id={`posts-${pkg?.id ?? "new"}`}
            type="number"
            min={0}
            max={50}
            value={form.blogPostCredits}
            onChange={(event) => setForm({ ...form, blogPostCredits: Number(event.target.value) })}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`optimisations-${pkg?.id ?? "new"}`}>Search-engine optimisations</Label>
          <Input
            id={`optimisations-${pkg?.id ?? "new"}`}
            type="number"
            min={0}
            max={20}
            value={form.seoOptimisations}
            onChange={(event) => setForm({ ...form, seoOptimisations: Number(event.target.value) })}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`lift-${pkg?.id ?? "new"}`}>Visibility lift sold (%)</Label>
          <Input
            id={`lift-${pkg?.id ?? "new"}`}
            type="number"
            min={0}
            max={100}
            value={form.visibilityLiftPercent}
            onChange={(event) => setForm({ ...form, visibilityLiftPercent: Number(event.target.value) })}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`duration-${pkg?.id ?? "new"}`}>Promotion runs for (days)</Label>
          <Input
            id={`duration-${pkg?.id ?? "new"}`}
            type="number"
            min={1}
            max={365}
            value={form.durationDays}
            onChange={(event) => setForm({ ...form, durationDays: Number(event.target.value) })}
          />
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={form.expertPostIncluded}
            onChange={(event) => setForm({ ...form, expertPostIncluded: event.target.checked })}
            className="size-4 rounded border-border"
          />
          Includes one expert-written post
        </label>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`sla-${pkg?.id ?? "new"}`}>Expert post due (business days)</Label>
          <Input
            id={`sla-${pkg?.id ?? "new"}`}
            type="number"
            min={0}
            max={30}
            disabled={!form.expertPostIncluded}
            value={form.expertPostSlaDays}
            onChange={(event) => setForm({ ...form, expertPostSlaDays: Number(event.target.value) })}
          />
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        {pkg ? (
          <label className="flex items-center gap-2 text-sm text-muted-foreground">
            <input
              type="checkbox"
              checked={form.active}
              onChange={(event) => setForm({ ...form, active: event.target.checked })}
              className="size-4 rounded border-border"
            />
            Available to buy
          </label>
        ) : (
          <span className="text-xs text-muted-foreground">A new package is available to buy straight away.</span>
        )}
        <Button type="submit" size="sm" disabled={busy}>
          {busy ? <Loader2 className="mr-1 size-3.5 animate-spin" aria-hidden /> : <Save className="mr-1 size-3.5" aria-hidden />}
          {pkg ? "Save package" : "Create package"}
        </Button>
      </div>
    </form>
  )
}
