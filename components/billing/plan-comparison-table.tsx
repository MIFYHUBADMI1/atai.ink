"use client"

import { Fragment, type ReactNode } from "react"
import { Check } from "lucide-react"

import { PlanActionButton } from "@/components/billing/plan-action-button"
import { formatUSD, type SubscriptionPlan } from "@/lib/billing/config"
import {
  bestValuePlanId,
  buildComparisonGroups,
  planPriceView,
  type BillingCycle,
  type PlanCellValue,
} from "@/lib/billing/plan-display"
import { cn } from "@/lib/utils"

interface PlanComparisonTableProps {
  plans: SubscriptionPlan[]
  allPlans: SubscriptionPlan[]
  activePlanId?: string | null
  currentPeriodEnd?: number | null
  currentBusinesses?: number
  billingCycle: BillingCycle
  returnPath?: string
  /** Public pricing sends logged-out buyers to signup. */
  pricing?: boolean
  isLoggedIn?: boolean
  /** Optional control rendered in the sticky comparison header. */
  headerExtra?: ReactNode
}

function CellValue({ value, compact = false }: { value: PlanCellValue; compact?: boolean }) {
  if (value === true) {
    return (
      <Check
        className={cn("size-4 text-primary", compact ? "inline-block" : "mx-auto")}
        aria-label="Included"
      />
    )
  }
  if (value === false || value === null || value === undefined) {
    return <span className="text-muted-foreground/50">—</span>
  }
  return <span className="break-words">{value}</span>
}

function PlanBadges({ plan, bestValue }: { plan: SubscriptionPlan; bestValue: string | null }) {
  return (
    <div className="flex shrink-0 flex-col items-end gap-1">
      {plan.popular ? (
        <span className="rounded-full bg-amber-500/10 px-2 py-0.5 text-[9px] font-medium uppercase tracking-wide text-amber-600 dark:text-amber-400">
          Popular
        </span>
      ) : null}
      {bestValue === plan.id ? (
        <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[9px] font-medium uppercase tracking-wide text-emerald-600 dark:text-emerald-400">
          Best value
        </span>
      ) : null}
    </div>
  )
}

function planBonus(plan: SubscriptionPlan): number {
  return Math.max(0, Math.trunc(plan.bonusCredits ?? 0))
}

export function PlanComparisonTable({
  plans,
  allPlans,
  activePlanId,
  currentPeriodEnd,
  currentBusinesses,
  billingCycle,
  returnPath,
  pricing = false,
  isLoggedIn = true,
  headerExtra,
}: PlanComparisonTableProps) {
  const groups = buildComparisonGroups(plans, billingCycle)
  const bestValue = bestValuePlanId(plans, billingCycle)

  return (
    <>
      <div className="hidden overflow-x-auto rounded-xl border border-border bg-card md:block">
        <table className="w-full min-w-[760px] border-collapse text-sm">
          <thead className="sticky top-0 z-20 bg-card">
            <tr>
              <th
                scope="col"
                className="sticky left-0 top-0 z-30 w-56 min-w-52 border-b border-border bg-card p-4 text-left align-top"
              >
                <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-muted-foreground">
                  Compare plans
                </p>
                <p className="mt-1 text-xs font-normal leading-5 text-muted-foreground">
                  Every limit below comes from the published plan catalog.
                </p>
                {headerExtra ? <div className="mt-3">{headerExtra}</div> : null}
              </th>
              {plans.map((plan) => {
                const price = planPriceView(plan, billingCycle)
                const bonus = planBonus(plan)
                return (
                  <th
                    key={plan.id}
                    scope="col"
                    className={cn(
                      "sticky top-0 min-w-40 border-b border-l border-border bg-card p-4 text-left align-top",
                      plan.popular && "bg-amber-500/[0.03]",
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className="font-semibold">{plan.name}</span>
                        <p className="mt-1 line-clamp-2 text-[11px] font-normal leading-4 text-muted-foreground">
                          {plan.tagline}
                        </p>
                      </div>
                      <PlanBadges plan={plan} bestValue={bestValue} />
                    </div>
                    <div className="mt-2 flex items-baseline gap-1 whitespace-nowrap">
                      <span className="text-xl font-semibold tracking-tight">{price.amount}</span>
                      {price.suffix ? (
                        <span className="text-xs text-muted-foreground">{price.suffix}</span>
                      ) : null}
                    </div>
                    {billingCycle === "annual" && price.savingsPct > 0 ? (
                      <p className="mt-1 text-[11px] font-medium text-amber-600 dark:text-amber-400">
                        Save {price.savingsPct}% · {formatUSD(price.savingsUSD)}
                      </p>
                    ) : null}
                    {bonus > 0 ? (
                      <p className="mt-1 text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                        +{bonus.toLocaleString()} bonus credits
                      </p>
                    ) : null}
                    <div className="mt-3">
                      <PlanActionButton
                        compact
                        plan={plan}
                        allPlans={allPlans}
                        activePlanId={activePlanId}
                        currentPeriodEnd={currentPeriodEnd}
                        currentBusinesses={currentBusinesses}
                        billingCycle={billingCycle}
                        returnPath={returnPath}
                        pricing={pricing}
                        isLoggedIn={isLoggedIn}
                      />
                    </div>
                  </th>
                )
              })}
            </tr>
          </thead>
          <tbody>
            {groups.map((group) => (
              <Fragment key={group.title}>
                <tr>
                  <th
                    colSpan={plans.length + 1}
                    scope="colgroup"
                    className="sticky left-0 border-b border-border bg-secondary/40 px-4 py-2 text-left font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground"
                  >
                    {group.title}
                  </th>
                </tr>
                {group.rows.map((row) => (
                  <tr key={`${group.title}-${row.label}`} className="border-b border-border/70 last:border-b-0">
                    <th
                      scope="row"
                      className="sticky left-0 z-10 w-56 min-w-52 bg-card px-4 py-3 text-left font-normal text-muted-foreground"
                    >
                      <span className="break-words">{row.label}</span>
                    </th>
                    {plans.map((plan) => (
                      <td
                        key={plan.id}
                        className={cn(
                          "border-l border-border/70 px-4 py-3 text-center text-foreground",
                          plan.popular && "bg-amber-500/[0.02]",
                        )}
                      >
                        <CellValue value={row.values[plan.id]} />
                      </td>
                    ))}
                  </tr>
                ))}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>

      <div className="space-y-4 md:hidden">
        {headerExtra ? <div className="flex justify-center">{headerExtra}</div> : null}
        {plans.map((plan) => {
          const price = planPriceView(plan, billingCycle)
          const bonus = planBonus(plan)
          return (
            <article key={plan.id} className="overflow-hidden rounded-xl border border-border bg-card">
              <div className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="font-semibold">{plan.name}</h3>
                    <p className="mt-1 text-xs leading-5 text-muted-foreground">{plan.tagline}</p>
                  </div>
                  <PlanBadges plan={plan} bestValue={bestValue} />
                </div>
                <div className="mt-3 flex items-baseline gap-1">
                  <span className="text-2xl font-semibold tracking-tight">{price.amount}</span>
                  {price.suffix ? (
                    <span className="text-xs text-muted-foreground">{price.suffix}</span>
                  ) : null}
                </div>
                {billingCycle === "annual" && price.savingsPct > 0 ? (
                  <p className="mt-1 text-[11px] font-medium text-amber-600 dark:text-amber-400">
                    Save {price.savingsPct}% · {formatUSD(price.savingsUSD)}
                  </p>
                ) : null}
                {bonus > 0 ? (
                  <p className="mt-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                    +{bonus.toLocaleString()} bonus credits
                  </p>
                ) : null}
                <div className="mt-3">
                  <PlanActionButton
                    plan={plan}
                    allPlans={allPlans}
                    activePlanId={activePlanId}
                    currentPeriodEnd={currentPeriodEnd}
                    currentBusinesses={currentBusinesses}
                    billingCycle={billingCycle}
                    returnPath={returnPath}
                    pricing={pricing}
                    isLoggedIn={isLoggedIn}
                  />
                </div>
              </div>

              <div className="border-t border-border">
                {groups.map((group) => (
                  <section key={`${plan.id}-${group.title}`} className="border-b border-border last:border-b-0">
                    <h4 className="bg-secondary/40 px-4 py-2 font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
                      {group.title}
                    </h4>
                    <dl className="divide-y divide-border/70">
                      {group.rows.map((row) => (
                        <div
                          key={`${plan.id}-${group.title}-${row.label}`}
                          className="flex items-start justify-between gap-3 px-4 py-2.5"
                        >
                          <dt className="min-w-0 text-xs text-muted-foreground">{row.label}</dt>
                          <dd className="max-w-[45%] shrink-0 text-right text-xs font-medium text-foreground">
                            <CellValue value={row.values[plan.id]} compact />
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </section>
                ))}
              </div>
            </article>
          )
        })}
      </div>
    </>
  )
}
