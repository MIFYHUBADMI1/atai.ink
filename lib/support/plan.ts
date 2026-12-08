import "server-only"

import { logger } from "@/lib/logging/logger"
import { resolveEntitlements } from "@/lib/billing/entitlements/service"
import { supportPlanFor, supportPlanFromEntitlement, type SupportPlan } from "./tier"

/** A failed plan read must not block a report; it routes to community. */
export async function supportPlanForUser(userId: string): Promise<SupportPlan> {
  try {
    return supportPlanFromEntitlement(await resolveEntitlements(userId))
  } catch (error) {
    logger.warn("support.plan", "Plan read failed; routing to community support", {
      userId,
      error: error instanceof Error ? error.message : String(error),
    })
    return supportPlanFor("community")
  }
}
