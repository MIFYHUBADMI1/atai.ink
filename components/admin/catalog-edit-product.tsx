"use client"

import { useRouter } from "next/navigation"
import { CatalogProductForm } from "@/components/admin/catalog-product-form"
import type { CatalogProductView } from "@/lib/billing/catalog/types"

export function CatalogEditProduct({ product }: { product: CatalogProductView }) {
  const router = useRouter()

  return (
    <CatalogProductForm
      product={product}
      heading={`Edit ${product.name}`}
      onCancel={() => router.push("/admin/billing/catalog")}
      onSaved={(_message, productId) => {
        router.push(
          `/admin/billing/catalog?select=${encodeURIComponent(productId ?? product.id)}`,
        )
        router.refresh()
      }}
    />
  )
}
