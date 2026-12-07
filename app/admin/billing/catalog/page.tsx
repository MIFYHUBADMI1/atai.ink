import { redirect } from "next/navigation"
import { AlertTriangle, Boxes, Database, ShieldCheck } from "lucide-react"
import { AdminNav } from "@/components/admin-nav"
import { Badge } from "@/components/ui/badge"
import { CatalogBackfillButton } from "@/components/admin/catalog-backfill-button"
import { CatalogCustomerPreview } from "@/components/admin/catalog-customer-preview"
import { CatalogManager } from "@/components/admin/catalog-manager"
import { CatalogPublications } from "@/components/admin/catalog-publications"
import { CatalogSourceBanner } from "@/components/admin/catalog-source-banner"
import { requireAdmin } from "@/lib/auth/session"
import { resolveAdminCatalogSnapshot } from "@/lib/billing/catalog/admin-context"
import { loadCustomerCatalogSnapshot, type CustomerCatalogSnapshot } from "@/lib/billing/catalog/customer-catalog"
import { listCatalogProducts } from "@/lib/billing/catalog/service"
import type { AdminCatalogSourceView } from "@/lib/billing/catalog/admin-source-types"
import type { CatalogProductView } from "@/lib/billing/catalog/types"

export const dynamic = "force-dynamic"

export default async function AdminCommercialCatalogPage({
  searchParams,
}: {
  searchParams: Promise<{ created?: string; select?: string }>
}) {
  try {
    await requireAdmin()
  } catch {
    redirect("/dashboard")
  }

  let products: CatalogProductView[] = []
  let loadError: string | null = null
  let source: AdminCatalogSourceView | undefined
  let customerSnapshot: CustomerCatalogSnapshot | null = null
  let customerPreviewError: string | null = null

  try {
    products = await listCatalogProducts()
  } catch {
    loadError = "The catalog database could not be read. No commercial values were changed."
  }

  try {
    source = (await resolveAdminCatalogSnapshot()).source
  } catch {
    source = undefined
  }

  try {
    customerSnapshot = await loadCustomerCatalogSnapshot()
  } catch {
    customerPreviewError = "The live customer catalog could not be read."
  }

  const checkoutState = source?.checkoutSource ?? "unknown"
  const params = await searchParams
  const requestedSelection = params.created ?? params.select ?? null
  const initialSelectedId =
    requestedSelection && products.some((product) => product.id === requestedSelection)
      ? requestedSelection
      : null
  const initialFlash = params.created
    ? "Product created with an initial draft. Publish it, then activate the new publication when you are ready."
    : null

  return (
    <div className="mx-auto w-full max-w-6xl px-6 py-8">
      <AdminNav />
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">
            <Boxes className="size-3.5" /> Commercial catalog
          </p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight">Catalog authoring</h1>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted-foreground">
            Create products, edit drafts, publish validated versions, retire a product from sale and
            archive identities. Published versions are immutable. The database catalog is authoritative
            by default: customer pricing, billing, onboarding, checkout and runtime reads follow the
            active publication, so activation or retirement is visible on the next request. Set
            <code className="mx-1 rounded bg-muted px-1 py-0.5 font-mono text-[11px]">CATALOG_AUTHORITY=code</code>
            to fall back to the code catalog.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline">
            <Database className="mr-1 size-3" /> {products.length} products
          </Badge>
          <Badge variant={checkoutState === "unavailable" ? "destructive" : "secondary"}>
            Checkout:{" "}
            {checkoutState === "db"
              ? "database catalog"
              : checkoutState === "unavailable"
                ? "unavailable (failing closed)"
                : checkoutState === "code"
                  ? "code catalog"
                  : "unknown"}
          </Badge>
          <CatalogBackfillButton />
        </div>
      </header>

      <CatalogSourceBanner source={source} />

      <div className="mt-5 flex items-start gap-2 rounded-lg border border-border bg-muted/30 px-4 py-3 text-xs text-muted-foreground">
        <ShieldCheck className="mt-0.5 size-4 shrink-0 text-emerald-600" />
        <p>
          Publishing writes an immutable <strong>candidate</strong> publication snapshot. Activation is a
          separate, audited action. Neither step changes Dodo products or alters existing subscriptions
          and payments. Retiring withdraws a published product from sale. Archiving withdraws an
          identity; on a published product it stops the offer immediately. Subscribers keep the terms
          they bought.
        </p>
      </div>

      {loadError ? (
        <div className="mt-6 flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          {loadError}
        </div>
      ) : null}

      <div className="mt-6">
        {customerSnapshot ? (
          <CatalogCustomerPreview snapshot={customerSnapshot} />
        ) : customerPreviewError ? (
          <p className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            {customerPreviewError}
          </p>
        ) : null}
      </div>

      <CatalogManager
        initialProducts={products}
        initialSelectedId={initialSelectedId}
        initialFlash={initialFlash}
      />
      <CatalogPublications />
    </div>
  )
}
