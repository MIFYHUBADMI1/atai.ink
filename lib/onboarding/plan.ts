import type { SubscriptionPlan } from "@/lib/billing/config"

export type OnboardingPlanCheck = {
  requiresCheckout: boolean
  /** False while the catalog is still loading, so the footer cannot finish early. */
  ready: boolean
  /** The plan that is fully confirmed for this account, or null. */
  confirmedPlanId?: string | null
}

/** Enterprise is a sales-led plan, not a self-serve choice in onboarding. */
export function selectablePlans<
  T extends { custom?: boolean; purchaseState?: string; sellable?: boolean },
>(plans: readonly T[]): T[] {
  return plans.filter(
    (plan) => !plan.custom && plan.purchaseState !== "contact" && plan.sellable !== false,
  )
}

/**
 * The plan the onboarding mission may treat as chosen. A paid selection is not
 * confirmed until checkout has put the account on it; when the catalog cannot
 * be read, no plan can be confirmed because its price is unknown.
 */
export function confirmedPlanFor(input: {
  selectedPlanId?: string
  requiresCheckout: boolean
  ready: boolean
  catalogUnavailable: boolean
}): string | null {
  const selected = input.selectedPlanId?.trim()
  if (!input.ready || !selected || input.requiresCheckout) return null
  // Without a catalog we cannot tell a free plan from a paid one, so no plan
  // is confirmed. Never guess a plan id here.
  if (input.catalogUnavailable) return null
  return selected
}

/**
 * A selected paid plan is only a choice until checkout completes. The
 * onboarding footer must not continue with it while the account is still on a
 * different plan, or "Continue with this plan" silently skips payment.
 */
export function requiresPaidCheckout(input: {
  selectedPlanId?: string
  activePlanId?: string
  plans: readonly Pick<SubscriptionPlan, "id" | "priceUSD">[]
}): boolean {
  const selected = input.selectedPlanId?.trim()
  if (!selected) return false
  const active = input.activePlanId?.trim()
  if (selected === active) return false
  const plan = input.plans.find((candidate) => candidate.id === selected)
  // A selection the catalog cannot resolve is not known to be free.
  return plan ? plan.priceUSD > 0 : true
}
