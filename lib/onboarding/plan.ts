import type { SubscriptionPlan } from "@/lib/billing/config"

export type OnboardingPlanCheck = {
  requiresCheckout: boolean
  /** False while the catalog is still loading, so the footer cannot finish early. */
  ready: boolean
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
 * A selected paid plan is only a choice until checkout completes. The
 * onboarding footer must not continue with it while the account is still on a
 * different plan, or "Continue with this plan" silently skips payment.
 */
export function requiresPaidCheckout(input: {
  selectedPlanId?: string
  activePlanId?: string
  plans: readonly Pick<SubscriptionPlan, "id" | "priceUSD">[]
}): boolean {
  const selected = input.selectedPlanId ?? "explorer"
  const active = input.activePlanId ?? "explorer"
  if (selected === active) return false
  const plan = input.plans.find((candidate) => candidate.id === selected)
  // A paid selection the catalog cannot resolve is not free; only an explicit
  // Explorer choice is.
  return plan ? plan.priceUSD > 0 : true
}
