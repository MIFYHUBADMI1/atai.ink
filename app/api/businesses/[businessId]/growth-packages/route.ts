import "server-only"

import { handleRouteError, ok } from "@/lib/api/respond"
import { requireUser } from "@/lib/auth/session"
import { actorOf, requireWorkspace } from "@/lib/business/http"
import { growthPackageOverview } from "@/lib/connected-business/growth-packages"

/**
 * GET /api/businesses/[businessId]/growth-packages
 *
 * The catalogue and the business's purchases. Free to read; the price on the
 * card is the number the purchase route charges.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ businessId: string }> }) {
  try {
    const user = await requireUser()
    await requireWorkspace(user.id, "read")
    const { businessId } = await params

    return ok(await growthPackageOverview({ businessId, actor: actorOf(user) }))
  } catch (error) {
    return handleRouteError("businesses.growth-packages.get", error)
  }
}
