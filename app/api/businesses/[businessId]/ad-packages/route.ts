import "server-only"

import { handleRouteError, ok } from "@/lib/api/respond"
import { requireUser } from "@/lib/auth/session"
import { actorOf, requireWorkspace } from "@/lib/business/http"
import { listAdPackageOffers, listAdPackagePromotions } from "@/lib/connected-business/ads-packages"

/**
 * GET /api/businesses/[businessId]/ad-packages
 *
 * The active advertising packages and the promotions this business already
 * bought. Reading is free; the price on a card is the number the purchase
 * route charges, and a running promotion is what disables that card.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ businessId: string }> }) {
  try {
    const user = await requireUser()
    await requireWorkspace(user.id, "read")
    const { businessId } = await params
    const actor = actorOf(user)
    const [packages, promotions] = await Promise.all([
      listAdPackageOffers({ businessId, actor }),
      listAdPackagePromotions({ businessId, actor }),
    ])
    return ok({ packages, promotions })
  } catch (error) {
    return handleRouteError("businesses.ad-packages.get", error)
  }
}
