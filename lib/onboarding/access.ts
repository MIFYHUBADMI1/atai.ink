import "server-only"

import { projectsCol, subscriptionRecordsCol } from "@/lib/db/collections"
import { getCustomerCatalogSnapshot } from "@/lib/billing/catalog/customer-catalog"
import type { SubscriptionStatus } from "@/lib/billing/config"
import { selectablePlans } from "@/lib/onboarding/plan"
import type { UserDoc } from "@/lib/types/db"

/** Statuses that still represent a live commercial relationship. Terminated
 * subscriptions fall through to the legacy checks. */
const ACTIVE_SUBSCRIPTION_STATUSES: SubscriptionStatus[] = [
  "trialing",
  "active",
  "past_due",
  "paused",
  "payment_failed",
]

type PlanCheckUser = Pick<UserDoc, "id" | "isAdmin" | "onboarding">

/**
 * A confirmed free catalog plan, a completed mission, or an admin account is
 * already past the plan gate. A paid `selectedPlanId` is only a choice until
 * checkout puts the account on it, so it is not enough on its own.
 * `planConfirmedAt` is written by the onboarding route after it resolves the
 * selected plan from the catalog; `completedAt` covers accounts that finished
 * the old mission before plans were recorded.
 */
export function hasChosenOnboardingPlan(user: PlanCheckUser): boolean {
  return Boolean(user.isAdmin || user.onboarding?.completedAt || user.onboarding?.planConfirmedAt)
}

/**
 * True when this account must finish the onboarding plan step before using
 * the workspace. A legacy account is exempt when it already has a live
 * subscription or any project: those predate the mission, and locking them
 * out would strand work that is already in progress. A paid plan chosen in
 * the mission but abandoned at checkout has neither, so it stays locked.
 */
export async function userNeedsOnboardingPlan(user: PlanCheckUser): Promise<boolean> {
  if (hasChosenOnboardingPlan(user)) return false

  const [subscription, project] = await Promise.all([
    subscriptionRecordsCol().then((col) =>
      col.findOne(
        { userId: user.id, status: { $in: ACTIVE_SUBSCRIPTION_STATUSES } },
        { projection: { _id: 1 } },
      ),
    ),
    projectsCol().then((col) => col.findOne({ userId: user.id }, { projection: { _id: 1 } })),
  ])
  if (subscription || project) return false

  const selectedPlanId = user.onboarding?.selectedPlanId?.trim()
  if (!selectedPlanId) return true

  // A free plan is a real plan, whatever the catalog calls it. Resolve the
  // selected id against the published catalog instead of assuming a plan id.
  const catalog = await getCustomerCatalogSnapshot()
  const selected = selectablePlans(catalog.plans).find((plan) => plan.id === selectedPlanId)
  return !(selected && selected.active !== false && selected.priceUSD === 0)
}
