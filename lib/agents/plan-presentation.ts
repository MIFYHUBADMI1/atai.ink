import "server-only"

import { subscriptionRecordsCol } from "@/lib/db/collections"
import { getCustomerCatalogSnapshot } from "@/lib/billing/catalog/customer-catalog"
import { anyAgent, sortPlansForDisplay } from "@/lib/billing/plan-display"

export interface AgentPlanLadderEntry {
  name: string
  included: boolean
  current?: boolean
}

export interface AgentPlanPresentation {
  plans?: AgentPlanLadderEntry[]
  requiredPlan: string
  currentPlan: string | null
}

const ACTIVE_STATUSES = ["trialing", "active", "past_due", "paused", "payment_failed"] as const

/**
 * The real plan ladder for the agents surface. The locked page used to carry a
 * hardcoded legacy ladder, so a catalog rename (Premium Starter -> Atai Pro)
 * and a plan that now includes agents were both invisible there.
 */
export async function getAgentPlanPresentation(userId: string): Promise<AgentPlanPresentation> {
  const [catalog, sub] = await Promise.all([
    getCustomerCatalogSnapshot().catch(() => null),
    (await subscriptionRecordsCol())
      .findOne(
        { userId, status: { $in: [...ACTIVE_STATUSES] } },
        { sort: { createdAt: -1 } },
      )
      .catch(() => null),
  ])

  const plans = catalog?.plans ?? []
  const currentId = sub?.commercialPlanId ?? sub?.planId
  const currentPlan =
    plans.find((plan) => plan.commercialPlanId === currentId || plan.id === currentId)?.name ??
    sub?.planName ??
    null

  const ladderPlans = plans.filter(
    (plan) =>
      plan.sellable !== false ||
      Boolean(currentId && (plan.commercialPlanId === currentId || plan.id === currentId)),
  )
  const ladder = sortPlansForDisplay(ladderPlans).map((plan) => ({
    name: plan.name,
    included: anyAgent(plan),
    current: Boolean(currentId && (plan.commercialPlanId === currentId || plan.id === currentId)),
  }))

  return {
    plans: ladder.length > 0 ? ladder : undefined,
    requiredPlan: ladder.find((plan) => plan.included)?.name ?? "Scale",
    currentPlan,
  }
}
