import { requireUser } from "@/lib/auth/session"
import { handleRouteError, ok } from "@/lib/api/respond"
import { supportPlanForUser } from "@/lib/support/plan"

/** GET /api/support/plan — the signed-in account's support level. */
export async function GET() {
  try {
    const user = await requireUser({ allowPlanless: true })
    return ok({ plan: await supportPlanForUser(user.id) })
  } catch (error) {
    return handleRouteError("api.support.plan", error)
  }
}
