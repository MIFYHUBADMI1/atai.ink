import { notFound, redirect } from "next/navigation"
import { Pencil } from "lucide-react"
import { AdminNav } from "@/components/admin-nav"
import { CatalogEditProduct } from "@/components/admin/catalog-edit-product"
import { requireAdmin } from "@/lib/auth/session"
import { getCatalogProduct } from "@/lib/billing/catalog/service"

export const dynamic = "force-dynamic"

export default async function EditCatalogProductPage({
  params,
}: {
  params: Promise<{ productId: string }>
}) {
  try {
    await requireAdmin()
  } catch {
    redirect("/dashboard")
  }

  const { productId } = await params
  const product = await getCatalogProduct(productId)
  if (!product) notFound()
  if (product.status === "archived" || product.status === "retired") {
    redirect("/admin/billing/catalog")
  }

  return (
    <div className="mx-auto w-full max-w-5xl px-6 py-8">
      <AdminNav />
      <header>
        <p className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">
          <Pencil className="size-3.5" /> Commercial catalog
        </p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">Edit {product.name}</h1>
        <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted-foreground">
          Editing creates a new immutable draft version. The product identity, slug, published
          versions and existing subscriptions do not change.
        </p>
      </header>
      <section className="mt-6">
        <CatalogEditProduct product={product} />
      </section>
    </div>
  )
}
