"use client"

import { useState } from "react"
import { Mail } from "lucide-react"
import { toast } from "sonner"

import { AuthTrigger } from "@/components/auth/auth-trigger"
import { CheckoutButton } from "@/components/billing/checkout-button"
import { PlanChangeDialog } from "@/components/billing/plan-change-dialog"
import { planCustomerInitiatedDowngrade } from "@/lib/billing/entitlements/downgrade"
import { PLAN_ORDER } from "@/lib/billing/catalog/plans"
import type { CommercialPlanId } from "@/lib/billing/entitlements/types"
import type { SubscriptionPlan } from "@/lib/billing/config"
import type { BillingCycle } from "@/lib/billing/plan-display"
import { cn } from "@/lib/utils"

const COMMERCIAL_PLAN_IDS = new Set<string>(PLAN_ORDER)

interface PlanActionButtonProps {
  plan: SubscriptionPlan
  allPlans: SubscriptionPlan[]
  activePlanId?: string | null
  currentPeriodEnd?: number | null
  currentBusinesses?: number
  billingCycle?: BillingCycle
  returnPath?: string
  className?: string
  compact?: boolean
  /** Public pricing sends logged-out buyers to signup instead of checkout. */
  pricing?: boolean
  isLoggedIn?: boolean
}

/**
 * The one call to action a plan needs: current, switch, purchase, contact.
 *
 * The switch path keeps the downgrade warning and the change dialog, because
 * replacing a paid plan is not the same click as buying a first one.
 */
export function PlanActionButton({
  plan,
  allPlans,
  activePlanId,
  currentPeriodEnd,
  currentBusinesses,
  billingCycle = "monthly",
  returnPath,
  className,
  compact = false,
  pricing = false,
  isLoggedIn = true,
}: PlanActionButtonProps) {
  const [dialogOpen, setDialogOpen] = useState(false)
  const [checkoutPending, setCheckoutPending] = useState(false)

  const isActive = activePlanId === plan.id
  const isFree = plan.priceUSD === 0
  const isContact = plan.custom || plan.purchaseState === "contact"
  const isSoon = plan.purchaseState === "soon"
  const activePlan = allPlans.find((candidate) => candidate.id === activePlanId) ?? null
  const hasOtherActivePlan = Boolean(activePlanId) && !isActive && Boolean(activePlan && activePlan.priceUSD > 0)
  const currentPlan = hasOtherActivePlan ? activePlan : null

  const annualAvailable =
    Boolean(plan.annualPriceUSD) && plan.annualPurchaseState === "available"
  const effectiveCycle: BillingCycle =
    billingCycle === "annual" && annualAvailable ? "annual" : "monthly"
  const isPurchasable =
    !isFree &&
    !isContact &&
    !isSoon &&
    (plan.purchaseState === "available" || plan.purchaseState === undefined)

  const downgrade =
    currentPlan &&
    plan.priceUSD < currentPlan.priceUSD &&
    currentBusinesses != null &&
    COMMERCIAL_PLAN_IDS.has(currentPlan.id) &&
    COMMERCIAL_PLAN_IDS.has(plan.id)
      ? planCustomerInitiatedDowngrade(
          currentPlan.id as CommercialPlanId,
          plan.id as CommercialPlanId,
          currentBusinesses,
        )
      : null

  const size = compact ? "px-3 py-2 text-xs" : "px-4 py-2.5 text-sm"

  function startSwitch() {
    if (!currentPlan) return
    setDialogOpen(true)
  }

  function confirmSwitch() {
    if (checkoutPending) return
    setCheckoutPending(true)
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 45_000)
    fetch("/api/billing/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type: "subscription",
        productId: plan.id,
        billingCycle: effectiveCycle,
        returnPath,
      }),
      signal: controller.signal,
    })
      .then((response) => response.json())
      .then((json) => {
        clearTimeout(timer)
        if (json.ok && json.data?.checkoutUrl) {
          window.location.href = json.data.checkoutUrl
          return
        }
        toast.error(json.error?.message ?? "Failed to start checkout. Please try again.")
        setCheckoutPending(false)
      })
      .catch((error) => {
        clearTimeout(timer)
        if ((error as { name?: string } | null)?.name === "AbortError") {
          toast.error("Checkout is taking longer than expected. Please try again.")
        } else {
          toast.error("Network error. Please try again.")
        }
        setCheckoutPending(false)
      })
  }

  const base = cn(
    "inline-flex w-full items-center justify-center gap-2 rounded-lg font-medium transition-colors",
    size,
    className,
  )

  const action = isActive ? (
    <button type="button" disabled className={cn(base, "border border-border bg-background/40 text-muted-foreground opacity-70")}>
      Current Plan
    </button>
  ) : isContact ? (
    <a
      href="mailto:support@atai.ink?subject=Atai%20plan%20enquiry"
      className={cn(base, "border border-border bg-background hover:bg-accent")}
    >
      <Mail className="size-3.5" /> Contact us
    </a>
  ) : isSoon ? (
    <button type="button" disabled className={cn(base, "border border-border bg-background/40 text-muted-foreground opacity-70")}>
      Coming soon
    </button>
  ) : hasOtherActivePlan && currentPlan ? (
    <button
      type="button"
      onClick={startSwitch}
      className={cn(
        base,
        plan.popular
          ? "bg-primary text-primary-foreground hover:bg-primary/90"
          : "border border-border bg-background hover:bg-accent",
      )}
    >
      Switch to {plan.name}
    </button>
  ) : isFree ? (
    pricing && !isLoggedIn ? (
      <AuthTrigger
        view="signup"
        next="/pricing"
        className={cn(base, "bg-primary text-primary-foreground hover:bg-primary/90")}
      >
        Get Started Free
      </AuthTrigger>
    ) : (
      <button type="button" disabled className={cn(base, "border border-border bg-background/40 text-muted-foreground opacity-70")}>
        Free plan
      </button>
    )
  ) : isPurchasable ? (
    pricing && !isLoggedIn ? (
      <AuthTrigger
        view="signup"
        next="/pricing"
        className={cn(
          base,
          plan.popular
            ? "bg-primary text-primary-foreground hover:bg-primary/90"
            : "border border-border bg-background hover:bg-accent",
        )}
      >
        Get Started
      </AuthTrigger>
    ) : (
      <CheckoutButton
        type="subscription"
        productId={plan.id}
        billingCycle={effectiveCycle}
        returnPath={returnPath}
        className={cn(
          "w-full",
          size,
          plan.popular
            ? "bg-primary text-primary-foreground hover:bg-primary/90"
            : "border border-border bg-background hover:bg-accent",
        )}
      >
        Upgrade
      </CheckoutButton>
    )
  ) : (
    <button type="button" disabled className={cn(base, "border border-border bg-background/40 text-muted-foreground opacity-70")}>
      Unavailable
    </button>
  )

  return (
    <>
      {action}
      {currentPlan ? (
        <PlanChangeDialog
          open={dialogOpen}
          onOpenChange={setDialogOpen}
          currentPlan={currentPlan}
          targetPlan={plan}
          currentPeriodEnd={currentPeriodEnd ?? null}
          loading={checkoutPending}
          downgradeImpact={
            downgrade
              ? {
                  allowedBusinessesInToPlan: downgrade.impact.allowedBusinessesInToPlan,
                  overLimit: downgrade.impact.overLimit,
                  consequences: downgrade.consequences,
                }
              : null
          }
          onConfirm={confirmSwitch}
        />
      ) : null}
    </>
  )
}
