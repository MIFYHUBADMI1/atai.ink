import { z } from "zod"

import { fail, handleRouteError, ok } from "@/lib/api/respond"
import { requireAdmin } from "@/lib/auth/session"
import { purchaseView, refundGrowthPackagePurchase, setExpertPostState } from "@/lib/growth-packages/purchases"
import { EXPERT_POST_STATES } from "@/lib/types/growth-packages"

/**
 * Admin actions on one purchase: fulfil the expert post, or refund it.
 *
 * A refund is a deliberate, reasoned move — it grants permanent credits back
 * through the ledger, so the reason is required and kept on the row.
 */

const PatchSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("expert_post"), state: z.enum(EXPERT_POST_STATES) }).strict(),
  z.object({ action: z.literal("refund"), reason: z.string().min(1).max(500) }).strict(),
])

export async function PATCH(req: Request, { params }: { params: Promise<{ purchaseId: string }> }) {
  try {
    const admin = await requireAdmin()
    const { purchaseId } = await params
    const parsed = PatchSchema.safeParse(await req.json().catch(() => ({})))
    if (!parsed.success) return fail("VALIDATION", "Check the action.", 422)

    const purchase =
      parsed.data.action === "refund"
        ? await refundGrowthPackagePurchase({ purchaseId, adminId: admin.id, reason: parsed.data.reason })
        : await setExpertPostState({ purchaseId, state: parsed.data.state, adminId: admin.id })

    return ok({ purchase: purchaseView(purchase) })
  } catch (e) {
    return handleRouteError("api.admin.growth-packages.purchase.patch", e)
  }
}
