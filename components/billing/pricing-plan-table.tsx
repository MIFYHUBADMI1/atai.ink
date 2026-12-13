"use client"

import { useState } from "react"

import { BillingCycleToggle } from "@/components/billing/billing-cycle-toggle"
import { CatalogSourceNotice } from "@/components/billing/catalog-source-notice"
import { PlanComparisonTable } from "@/components/billing/plan-comparison-table"
import type { SubscriptionPlan } from "@/lib/billing/config"
import {
  annualOfferForPlans,
  sortPlansForDisplay,
  type BillingCycle,
} from "@/lib/billing/plan-display"

interface PricingPlanTableProps {
  plans: SubscriptionPlan[]
  allPlans: SubscriptionPlan[]
  isLoggedIn: boolean
  catalogSource?: "db" | "code"
}

/**
 * The public pricing table. It deliberately uses the same projection and
 * comparison rows as billing, so a visitor comparing plans on /pricing sees
 * the database limits rather than a marketing-only summary.
 */
export function PricingPlanTable({
  plans,
  allPlans,
  isLoggedIn,
  catalogSource,
}: PricingPlanTableProps) {
  const [cycle, setCycle] = useState<BillingCycle>("monthly")
  const sortedPlans = sortPlansForDisplay(plans)
  const sortedAllPlans = sortPlansForDisplay(allPlans)
  const offer = annualOfferForPlans(sortedPlans)
  const billingCycle: BillingCycle = offer.offered ? cycle : "monthly"

  return (
    <>
      {catalogSource === "code" ? (
        <div className="mt-4">
          <CatalogSourceNotice source={catalogSource} />
        </div>
      ) : null}
      <div className="mt-6">
        <PlanComparisonTable
          plans={sortedPlans}
          allPlans={sortedAllPlans}
          activePlanId={null}
          currentBusinesses={0}
          billingCycle={billingCycle}
          returnPath="/pricing"
          pricing
          isLoggedIn={isLoggedIn}
          headerExtra={
            offer.offered ? (
              <BillingCycleToggle cycle={billingCycle} onChange={setCycle} offer={offer} />
            ) : undefined
          }
        />
        <p className="mt-3 text-center text-xs text-muted-foreground">
          Best value is calculated from credits per $1 in the selected billing cycle.
        </p>
      </div>
    </>
  )
}
