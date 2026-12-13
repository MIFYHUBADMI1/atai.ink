"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ArrowLeft, RefreshCw } from "lucide-react"

import { BillingCycleToggle } from "@/components/billing/billing-cycle-toggle"
import { CatalogSourceNotice } from "@/components/billing/catalog-source-notice"
import { PlanComparisonTable } from "@/components/billing/plan-comparison-table"
import { SettingsShell } from "@/components/settings/settings-shell"
import { useBillingOverview } from "@/lib/client/billing-overview"
import {
  annualOfferForPlans,
  sortPlansForDisplay,
  type BillingCycle,
} from "@/lib/billing/plan-display"

export default function ComparePlansPage() {
  const router = useRouter()
  const { session, sessionLoading, data, error, isLoading, refresh } = useBillingOverview()
  const [cycle, setCycle] = useState<BillingCycle>("monthly")

  useEffect(() => {
    if (!sessionLoading && !session) router.replace("/login?next=%2Fsettings%2Fbilling%2Fcompare")
  }, [session, sessionLoading, router])

  if (sessionLoading || !session) return null

  const plans = sortPlansForDisplay(
    (data?.plans ?? []).filter((plan) => plan.sellable !== false),
  )
  const offer = annualOfferForPlans(plans)
  const billingCycle: BillingCycle = offer.offered ? cycle : "monthly"
  const freePlan = plans.find((plan) => plan.priceUSD === 0)
  const activePlanId =
    data?.activeCommercialPlanId ?? data?.subscription?.planId ?? freePlan?.id ?? null
  const loading = isLoading && !data

  return (
    <SettingsShell title="Compare plans">
      <div className="flex flex-col gap-6">
        <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <Link
              href="/settings/billing"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-primary"
            >
              <ArrowLeft className="size-3.5" /> Billing
            </Link>
            <h1 className="mt-3 text-3xl font-semibold tracking-tight">Compare plans</h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
              The same plans, prices and limits shown on Billing — side by side, with nothing hidden.
            </p>
          </div>
          <BillingCycleToggle cycle={billingCycle} onChange={setCycle} offer={offer} />
        </header>

        <CatalogSourceNotice source={data?.catalogSource} />

        {error ? (
          <section className="rounded-xl border border-destructive/30 bg-destructive/5 p-5">
            <p className="text-sm font-medium text-destructive">Plans couldn&apos;t be loaded</p>
            <p className="mt-1 text-sm text-muted-foreground">
              The published plan catalog could not be read. No placeholder prices are shown.
            </p>
            <button
              type="button"
              onClick={() => void refresh()}
              className="mt-3 inline-flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-sm font-medium hover:bg-accent"
            >
              <RefreshCw className="size-3.5" /> Retry
            </button>
          </section>
        ) : loading ? (
          <div className="animate-pulse rounded-xl border border-border bg-card p-5">
            <div className="h-5 w-40 rounded bg-muted" />
            <div className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-4">
              {Array.from({ length: 4 }).map((_, index) => (
                <div key={index} className="h-32 rounded-lg bg-muted" />
              ))}
            </div>
            <div className="mt-5 space-y-3">
              {Array.from({ length: 8 }).map((_, index) => (
                <div key={index} className="h-4 w-full rounded bg-muted" />
              ))}
            </div>
          </div>
        ) : plans.length === 0 ? (
          <section className="rounded-xl border border-border bg-card p-6">
            <p className="text-sm font-medium">No plans are published right now</p>
            <p className="mt-1 text-sm text-muted-foreground">
              The catalog is empty or every plan has been withdrawn. Try again once a plan is published.
            </p>
            <button
              type="button"
              onClick={() => void refresh()}
              className="mt-3 inline-flex items-center gap-2 rounded-lg border border-border bg-background px-3 py-2 text-sm font-medium hover:bg-accent"
            >
              <RefreshCw className="size-3.5" /> Refresh
            </button>
          </section>
        ) : (
          <PlanComparisonTable
            plans={plans}
            allPlans={data?.plans ?? plans}
            activePlanId={activePlanId}
            currentPeriodEnd={data?.subscription?.currentPeriodEnd ?? null}
            currentBusinesses={data?.businessCount ?? 0}
            billingCycle={billingCycle}
            returnPath="/settings/billing/compare"
          />
        )}
      </div>
    </SettingsShell>
  )
}
