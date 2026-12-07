import { requireAdmin } from "@/lib/auth/session"
import { handleRouteError, ok } from "@/lib/api/respond"
import { deleteCatalogProduct } from "@/lib/billing/catalog/deletion"

export const dynamic = "force-dynamic"

/** Permanently delete a catalog product and archive its Dodo products. */
export async function POST(
  req: Request,
  { params }: { params: Promise<{ productId: string }> },
) {
  try {
    const admin = await requireAdmin()
    const { productId } = await params
    const body = await req.json().catch(() => ({}))
    const result = await deleteCatalogProduct({
      productId,
      body,
      actor: { id: admin.id, email: admin.email },
    })
    return ok(result)
  } catch (error) {
    return handleRouteError("api.admin.billing.catalog.delete", error)
  }
}
