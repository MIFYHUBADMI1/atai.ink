"use client"

import { useEffect, useState } from "react"
import useSWR from "swr"
import { toast } from "sonner"
import { CheckoutButton } from "@/components/billing/checkout-button"
import { PlanChangeDialog } from "@/components/billing/plan-change-dialog"
import { formatUSD, type SubscriptionPlan } from "@/lib/billing/config"
import { jsonFetcher } from "@/lib/client/api"
import { confirmedPlanFor, requiresPaidCheckout, selectablePlans, type OnboardingPlanCheck } from "@/lib/onboarding/plan"
import { cn } from "@/lib/utils"

type Overview = {
  subscription: { planId: string; currentPeriodEnd: number | null; cancelAtPeriodEnd: boolean } | null
  activeCommercialPlanId?: string | null
  plans?: SubscriptionPlan[]
}

export function OnboardingPlanStep({
  selectedPlanId,
  onSelect,
  onBeforeCheckout,
  onPlanCheckChange,
}: {
  selectedPlanId?: string
  onSelect: (planId: string) => void
  onBeforeCheckout?: () => void | Promise<void>
  onPlanCheckChange?: (check: OnboardingPlanCheck) => void
}) {
  const { data, error } = useSWR<Overview>("/api/billing/overview", jsonFetcher)
  const plans = selectablePlans(data?.plans ?? [])
  const activePlanId = data?.activeCommercialPlanId ?? data?.subscription?.planId ?? null
  const [changeTo, setChangeTo] = useState<string | null>(null)
  const [checkoutPending, setCheckoutPending] = useState(false)
  const current = plans.find((p) => p.id === activePlanId)
  const target = plans.find((p) => p.id === changeTo)
  const onPaidPlan = Boolean(current && current.priceUSD > 0)
  const catalogUnavailable = Boolean(error) || Boolean(data && plans.length === 0)
  const requiresCheckout =
    plans.length > 0 &&
    requiresPaidCheckout({ selectedPlanId: selectedPlanId || undefined, activePlanId: activePlanId ?? undefined, plans })
  // A plan can only be confirmed against a catalog that actually resolved.
  const plansReady = Boolean(data) && plans.length > 0
  const confirmedPlanId = confirmedPlanFor({
    selectedPlanId,
    requiresCheckout,
    ready: plansReady,
    catalogUnavailable,
  })

  useEffect(() => {
    if (selectedPlanId || !activePlanId) return
    if (!plans.some((plan) => plan.id === activePlanId)) return
    onSelect(activePlanId)
  }, [activePlanId, plans, selectedPlanId, onSelect])

  useEffect(() => {
    onPlanCheckChange?.({ requiresCheckout, ready: plansReady, confirmedPlanId })
  }, [onPlanCheckChange, plansReady, requiresCheckout, confirmedPlanId])

  async function startCheckout(planId: string) {
    setCheckoutPending(true)
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 45_000)
    let navigating = false
    try {
      await onBeforeCheckout?.()
      const r = await fetch("/api/billing/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "subscription", productId: planId, returnPath: "/dashboard" }),
        signal: controller.signal,
      })
      const json = await r.json()
      if (json.ok && json.data?.checkoutUrl) {
        navigating = true
        window.location.href = json.data.checkoutUrl
        return
      }
      toast.error(json.error?.message ?? "Failed to start checkout. Please try again.")
    } catch (err) {
      if ((err as { name?: string } | null)?.name === "AbortError") {
        toast.error("Checkout is taking longer than expected. Please try again.")
      } else {
        toast.error("Failed to start checkout. Please try again.")
      }
    } finally {
      clearTimeout(timer)
      if (!navigating) setCheckoutPending(false)
    }
  }

  return (
    <div className="flex min-h-0 flex-col gap-3">
      <div className="shrink-0">
        <h1 className="text-xl font-black tracking-tight sm:text-2xl">Choose your plan</h1>
        <p className="mt-1 text-sm leading-5 text-muted-foreground">
          Pick a plan to continue. You can change this later in billing.
        </p>
      </div>
      {plans.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {catalogUnavailable ? "Plans are temporarily unavailable." : "Loading plans…"}
        </p>
      ) : (
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {plans.filter((plan) => plan.active).map((plan) => {
          const isCurrent = plan.id === activePlanId
          const selected = selectedPlanId === plan.id
          return (
            <div
              key={plan.id}
              className={cn(
                "rounded-xl border px-3 py-2.5",
                selected ? "border-indigo-500/40 bg-indigo-500/5" : "border-border bg-card",
              )}
            >
              <button type="button" className="w-full text-left" onClick={() => onSelect(plan.id)}>
                <p className="flex items-center justify-between gap-3 text-sm font-medium">
                  {plan.name}
                  <span className="font-mono text-xs text-muted-foreground">
                    {plan.priceUSD === 0 ? "Free" : `${formatUSD(plan.priceUSD)}/mo`}
                  </span>
                </p>
                <p className="mt-0.5 truncate text-xs text-muted-foreground">{plan.tagline}</p>
                {isCurrent ? <p className="mt-1 text-xs text-emerald-600 dark:text-emerald-400">Current plan</p> : null}
              </button>
              {plan.priceUSD > 0 && selected ? (
                <div className="mt-2 flex flex-wrap gap-2">
                  {onPaidPlan && activePlanId !== plan.id ? (
                    <button
                      type="button"
                      className="inline-flex h-8 items-center rounded-lg border border-border px-3 text-sm hover:bg-accent"
                      onClick={() => setChangeTo(plan.id)}
                    >
                      Change plan
                    </button>
                  ) : activePlanId === plan.id ? null : (
                    <CheckoutButton type="subscription" productId={plan.id} returnPath="/dashboard" onBeforeCheckout={onBeforeCheckout} className="h-8 rounded-lg px-3 text-sm" disabled={checkoutPending}>
                      Checkout {plan.name}
                    </CheckoutButton>
                  )}
                </div>
              ) : null}
            </div>
          )
        })}
      </div>
      )}
      {requiresCheckout ? (
        <p className="text-xs leading-5 text-amber-700 dark:text-amber-300">
          Complete checkout above to start this plan, or choose a free plan to continue.
        </p>
      ) : null}
      {current && target ? (
        <PlanChangeDialog
          open={Boolean(changeTo)}
          onOpenChange={(open) => {
            if (!open) setChangeTo(null)
          }}
          currentPlan={current}
          targetPlan={target}
          currentPeriodEnd={data?.subscription?.currentPeriodEnd ?? null}
          loading={checkoutPending}
          onConfirm={() => {
            void startCheckout(target.id)
          }}
        />
      ) : null}
    </div>
  )
}
