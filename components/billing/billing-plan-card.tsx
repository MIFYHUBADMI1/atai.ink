"use client"

import Link from "next/link"
import { Check } from "lucide-react"

import { PlanActionButton } from "@/components/billing/plan-action-button"
import { formatUSD, type SubscriptionPlan } from "@/lib/billing/config"
import {
  planHighlights,
  planPriceView,
  type BillingCycle,
} from "@/lib/billing/plan-display"
import { cn } from "@/lib/utils"

interface BillingPlanCardProps {
  plan: SubscriptionPlan
  allPlans: SubscriptionPlan[]
  activePlanId?: string | null
  currentPeriodEnd?: number | null
  currentBusinesses?: number
  billingCycle?: BillingCycle
  returnPath?: string
}

export function BillingPlanCard({
  plan,
  allPlans,
  activePlanId,
  currentPeriodEnd,
  currentBusinesses,
  billingCycle = "monthly",
  returnPath,
}: BillingPlanCardProps) {
  const price = planPriceView(plan, billingCycle)
  const highlights = planHighlights(plan)
  const popular = plan.popular === true
  const bonus = Math.max(0, Math.trunc(plan.bonusCredits ?? 0))

  return (
    <article
      className={cn(
        "flex h-full min-w-0 flex-col rounded-xl border bg-card p-5",
        popular ? "border-amber-500/50 shadow-sm shadow-amber-500/5" : "border-border",
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-lg font-semibold tracking-tight">{plan.name}</h3>
          <p className="mt-1 line-clamp-2 text-sm leading-6 text-muted-foreground">{plan.tagline}</p>
        </div>
        {popular ? (
          <span className="shrink-0 rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-amber-600 dark:text-amber-400">
            Most Popular
          </span>
        ) : null}
      </div>

      <div className="mt-5 min-w-0">
        <div className="flex items-baseline gap-1 whitespace-nowrap">
          <span className="text-3xl font-semibold tracking-tight">{price.amount}</span>
          {price.suffix ? <span className="text-sm text-muted-foreground">{price.suffix}</span> : null}
        </div>
        <div className="mt-1 flex min-h-5 flex-wrap items-center gap-2 text-xs text-muted-foreground">
          {price.note ? <span>{price.note}</span> : null}
          {billingCycle === "annual" && price.savingsPct > 0 ? (
            <span className="rounded-full bg-amber-500/10 px-2 py-0.5 font-medium text-amber-600 dark:text-amber-400">
              Save {price.savingsPct}% · {formatUSD(price.savingsUSD)}
            </span>
          ) : null}
          {bonus > 0 ? (
            <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 font-medium text-emerald-600 dark:text-emerald-400">
              +{bonus.toLocaleString()} bonus credits
            </span>
          ) : null}
        </div>
      </div>

      <div className="mt-5">
        <PlanActionButton
          plan={plan}
          allPlans={allPlans}
          activePlanId={activePlanId}
          currentPeriodEnd={currentPeriodEnd}
          currentBusinesses={currentBusinesses}
          billingCycle={billingCycle}
          returnPath={returnPath}
        />
      </div>

      <ul className="mt-5 flex flex-col gap-2 border-t border-border pt-4">
        {highlights.map((highlight) => (
          <li key={highlight} className="flex min-w-0 items-start gap-2 text-sm">
            <Check className="mt-0.5 size-3.5 shrink-0 text-primary" />
            <span className="min-w-0 break-words text-muted-foreground">{highlight}</span>
          </li>
        ))}
      </ul>

      <Link
        href="/settings/billing/compare"
        className="mt-auto inline-flex items-center gap-1 pt-5 text-xs font-medium text-muted-foreground transition-colors hover:text-primary"
      >
        Compare plans <span aria-hidden="true">→</span>
      </Link>
    </article>
  )
}

export function BillingPlanSkeletons({ count = 4 }: { count?: number }) {
  return (
    <div className="mt-5 grid grid-cols-1 items-stretch gap-4 md:grid-cols-2 xl:grid-cols-4">
      {Array.from({ length: count }).map((_, index) => (
        <div key={index} className="animate-pulse rounded-xl border border-border bg-card p-5">
          <div className="h-5 w-24 rounded bg-muted" />
          <div className="mt-3 h-3 w-full rounded bg-muted" />
          <div className="mt-1 h-3 w-2/3 rounded bg-muted" />
          <div className="mt-6 h-9 w-28 rounded bg-muted" />
          <div className="mt-6 h-10 w-full rounded-lg bg-muted" />
          <div className="mt-5 space-y-2 border-t border-border pt-4">
            <div className="h-3 w-3/4 rounded bg-muted" />
            <div className="h-3 w-2/3 rounded bg-muted" />
            <div className="h-3 w-1/2 rounded bg-muted" />
          </div>
          <div className="mt-6 h-3 w-24 rounded bg-muted" />
        </div>
      ))}
    </div>
  )
}
