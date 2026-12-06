import { requireAdmin } from "@/lib/auth/session"
import { handleRouteError, ok } from "@/lib/api/respond"
import { previewRetireCatalogProduct } from "@/lib/billing/catalog/retire-preview"

export const dynamic = "force-dynamic"

/** Read-only projection of what retiring this product changes for customers. */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ productId: string }> },
) {
  try {
    await requireAdmin()
    const { productId } = await params
    const preview = await previewRetireCatalogProduct({ productId })
    return ok(preview)
  } catch (error) {
    return handleRouteError("api.admin.billing.catalog.retire-preview", error)
  }
}
