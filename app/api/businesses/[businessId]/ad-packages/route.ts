import "server-only"

import { handleRouteError, ok } from "@/lib/api/respond"
import { requireUser } from "@/lib/auth/session"
import { actorOf, requireWorkspace } from "@/lib/business/http"
import { listAdPackageOffers } from "@/lib/connected-business/ads-packages"

/**
 * GET /api/businesses/[businessId]/ad-packages
 *
 * The active advertising packages. Reading is free; the price on a card is the
 * number the purchase route charges.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ businessId: string }> }) {
  try {
    const user = await requireUser()
    await requireWorkspace(user.id, "read")
    const { businessId } = await params
    return ok({ packages: await listAdPackageOffers({ businessId, actor: actorOf(user) }) })
  } catch (error) {
    return handleRouteError("businesses.ad-packages.get", error)
  }
}
