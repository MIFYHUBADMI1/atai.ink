import { redirect } from "next/navigation"
import { Plus } from "lucide-react"
import { AdminNav } from "@/components/admin-nav"
import { CatalogNewProduct } from "@/components/admin/catalog-new-product"
import { requireAdmin } from "@/lib/auth/session"

export const dynamic = "force-dynamic"

export default async function NewCatalogProductPage() {
  try {
    await requireAdmin()
  } catch {
    redirect("/dashboard")
  }

  return (
    <div className="mx-auto w-full max-w-5xl px-6 py-8">
      <AdminNav />
      <header>
        <p className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">
          <Plus className="size-3.5" /> Commercial catalog
        </p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">Create a product</h1>
        <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted-foreground">
          Choose a subscription plan or a permanent credit pack, then fill in its commercial terms.
          Saving creates a draft; publishing and activation remain separate audited steps.
        </p>
      </header>
      <CatalogNewProduct />
    </div>
  )
}
