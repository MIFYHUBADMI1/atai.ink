"use client"

import { Fragment, type ReactNode } from "react"
import { Check } from "lucide-react"

import { PlanActionButton } from "@/components/billing/plan-action-button"
import type { SubscriptionPlan } from "@/lib/billing/config"
import {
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

function CellValue({ value }: { value: PlanCellValue }) {
  if (value === true) return <Check className="mx-auto size-4 text-primary" aria-label="Included" />
  if (value === false || value === null || value === undefined) {
    return <span className="text-muted-foreground/50">—</span>
  }
  return <span className="break-words">{value}</span>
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
  const groups = buildComparisonGroups(plans)

  return (
    <div className="overflow-x-auto rounded-xl border border-border bg-card">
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
              const popular = plan.popular === true
              return (
                <th
                  key={plan.id}
                  scope="col"
                  className={cn(
                    "sticky top-0 min-w-40 border-b border-l border-border bg-card p-4 text-left align-top",
                    popular && "bg-amber-500/[0.03]",
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-semibold">{plan.name}</span>
                    {popular ? (
                      <span className="shrink-0 rounded-full bg-amber-500/10 px-2 py-0.5 text-[9px] font-medium uppercase tracking-wide text-amber-600 dark:text-amber-400">
                        Popular
                      </span>
                    ) : null}
                  </div>
                  <div className="mt-2 flex items-baseline gap-1 whitespace-nowrap">
                    <span className="text-xl font-semibold tracking-tight">{price.amount}</span>
                    {price.suffix ? (
                      <span className="text-xs text-muted-foreground">{price.suffix}</span>
                    ) : null}
                  </div>
                  {billingCycle === "annual" && price.savingsPct > 0 ? (
                    <p className="mt-1 text-[11px] font-medium text-amber-600 dark:text-amber-400">
                      Save {price.savingsPct}%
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
  )
}
