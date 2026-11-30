"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { AlertTriangle, ArrowRight, Coins, Crown, Sparkles } from "lucide-react"
import useSWR from "swr"

import { CheckoutButton } from "@/components/billing/checkout-button"
import { PlanCard } from "@/components/billing/plan-card"
import { Skeleton } from "@/components/ui/skeleton"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { jsonFetcher, useSession } from "@/lib/client/api"
import { CREDIT_UNIT_NAME, formatUSD, type PermanentCreditPack, type SubscriptionPlan } from "@/lib/billing/config"
import { cn } from "@/lib/utils"

/** Below this the rail asks for a top-up or an upgrade instead of a quiet
 *  "add credits" prompt. Keep it a named threshold so the copy and test agree. */
export const LOW_CREDITS_THRESHOLD = 130_000

export type BusinessBillingMode = "upgrade" | "add_credits" | "low_credits"
export type BusinessBillingTab = "plans" | "packs"

export function billingModeFor({ hasPaidPlan, available }: { hasPaidPlan: boolean; available: number }): BusinessBillingMode {
  if (!hasPaidPlan) return "upgrade"
  return available > LOW_CREDITS_THRESHOLD ? "add_credits" : "low_credits"
}

interface BillingOverview {
  balance: { total: number; subscription: number; permanent: number }
  subscription: { planId: string; currentPeriodEnd: number | null } | null
  plans?: SubscriptionPlan[]
  packs?: PermanentCreditPack[]
  activeCommercialPlanId?: string | null
  businessCount?: number
  welcomeBonusCredits?: number
}

const MODE_COPY: Record<BusinessBillingMode, { title: string; description: string; cta: string; icon: typeof Crown }> = {
  upgrade: {
    title: "Upgrade your plan",
    description: "Unlock more powerful features and higher limits.",
    cta: "Upgrade Now",
    icon: Crown,
  },
  add_credits: {
    title: "Add more credits",
    description: "Top up without changing your plan.",
    cta: "Add credits",
    icon: Coins,
  },
  low_credits: {
    title: "Running low on credits",
    description: "Top up or upgrade your plan to boost your work and get more credits.",
    cta: "See options",
    icon: AlertTriangle,
  },
}

/** The rail card itself, kept presentational so its three states are testable
 *  without a session or a DOM. */
export function BusinessBillingPrompt({
  mode,
  available,
  onOpen,
}: {
  mode: BusinessBillingMode
  available: number
  onOpen: () => void
}) {
  const copy = MODE_COPY[mode]
  const Icon = copy.icon
  const low = mode === "low_credits"

  return (
    <button
      type="button"
      onClick={onOpen}
      className={cn(
        "block w-full rounded-2xl border p-3.5 text-left text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        low
          ? "border-amber-500/30 bg-amber-500/10 hover:bg-amber-500/15"
          : "border-primary/20 bg-primary/10 hover:bg-primary/15",
      )}
    >
      <div className="flex items-center gap-2">
        <Icon className={cn("size-4", low ? "text-amber-600 dark:text-amber-400" : "text-primary")} aria-hidden />
        <p className="text-sm font-semibold">{copy.title}</p>
      </div>
      <p className="mt-1 text-[11px] leading-4 text-muted-foreground">
        {mode === "add_credits" || mode === "low_credits"
          ? `${available.toLocaleString()} ${CREDIT_UNIT_NAME} available. ${copy.description}`
          : copy.description}
      </p>
      <span className={cn("mt-2.5 inline-flex items-center gap-1 text-[11px] font-semibold", low ? "text-amber-700 dark:text-amber-400" : "text-primary")}>
        {copy.cta} <ArrowRight className="size-3" aria-hidden />
      </span>
    </button>
  )
}

/** The in-page purchase sheet. Kept separate from the rail card so the modal
 *  can be rendered and tested without a live session or a fetched catalog. */
export function BusinessBillingDialog({
  open,
  onOpenChange,
  mode,
  available,
  plans,
  packs,
  activePlanId = null,
  currentPeriodEnd = null,
  businessCount,
  welcomeBonusCredits,
  loading = false,
  failed = false,
  returnPath = "/settings/billing",
  initialTab = "plans",
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  mode: BusinessBillingMode
  available: number
  plans: SubscriptionPlan[]
  packs: PermanentCreditPack[]
  activePlanId?: string | null
  currentPeriodEnd?: number | null
  businessCount?: number
  welcomeBonusCredits?: number
  loading?: boolean
  failed?: boolean
  returnPath?: string
  initialTab?: BusinessBillingTab
}) {
  const [tab, setTab] = useState<BusinessBillingTab>(initialTab)

  useEffect(() => {
    if (open) setTab(initialTab)
  }, [open, initialTab])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] gap-0 overflow-y-auto sm:max-w-5xl">
        <DialogHeader className="pr-8">
          <div className="flex items-center gap-2 text-primary">
            <Sparkles className="size-4" aria-hidden />
            <span className="font-mono text-[10px] uppercase tracking-widest">Billing</span>
          </div>
          <DialogTitle className="mt-1.5 text-lg">
            {mode === "upgrade"
              ? "Upgrade your plan"
              : mode === "add_credits"
                ? "Add more credits"
                : "Running low on credits"}
          </DialogTitle>
          <DialogDescription>
            {mode === "upgrade"
              ? "Choose a plan to unlock monthly credits and higher limits. You can also buy a one-time pack."
              : mode === "add_credits"
                ? `You have ${available.toLocaleString()} ${CREDIT_UNIT_NAME} available. Add a pack now, or move to a bigger plan for a larger monthly grant.`
                : `You have ${available.toLocaleString()} ${CREDIT_UNIT_NAME} available. Top up to keep working, or upgrade for a larger monthly grant.`}
          </DialogDescription>
        </DialogHeader>

        <div className="mt-4 flex gap-1 rounded-xl border border-border bg-muted/40 p-1">
          <button
            type="button"
            onClick={() => setTab("plans")}
            className={cn(
              "flex-1 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
              tab === "plans" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
            )}
          >
            Plans
          </button>
          <button
            type="button"
            onClick={() => setTab("packs")}
            className={cn(
              "flex-1 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
              tab === "packs" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
            )}
          >
            Credit packs
          </button>
        </div>

        <div className="mt-4">
          {loading ? (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <Skeleton className="h-48 rounded-xl" />
              <Skeleton className="h-48 rounded-xl" />
              <Skeleton className="h-48 rounded-xl" />
            </div>
          ) : failed ? (
            <div className="rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground">
              We couldn&apos;t load the live plans just now.{" "}
              <Link href="/settings/billing" className="underline underline-offset-3 hover:text-foreground">
                Open billing
              </Link>{" "}
              to see every option.
            </div>
          ) : tab === "plans" ? (
            plans.length > 0 ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {plans.map((plan) => (
                  <PlanCard
                    key={plan.id}
                    plan={plan}
                    activePlanId={activePlanId}
                    currentPeriodEnd={currentPeriodEnd}
                    isLoggedIn
                    allPlans={plans}
                    currentBusinesses={businessCount}
                    welcomeBonusCredits={welcomeBonusCredits}
                    outcomes={plan.features.slice(0, 3)}
                    returnPath={returnPath}
                  />
                ))}
              </div>
            ) : (
              <p className="rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground">
                Plans are temporarily unavailable.{" "}
                <Link href="/settings/billing" className="underline underline-offset-3 hover:text-foreground">
                  Open billing
                </Link>
                .
              </p>
            )
          ) : packs.length > 0 ? (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {packs.map((pack) => (
                <div
                  key={pack.id}
                  className={cn(
                    "rounded-xl border border-border bg-card p-4",
                    pack.popular && "border-primary/30",
                  )}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-medium">{pack.label}</p>
                      <p className="mt-1 text-2xl font-bold text-primary">{formatUSD(pack.priceUSD)}</p>
                    </div>
                    {pack.popular ? (
                      <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary">
                        Popular
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-2 text-xs text-muted-foreground">
                    {pack.credits > 0 ? `$${(pack.priceUSD / pack.credits).toFixed(4)} per credit` : "—"}
                  </p>
                  <CheckoutButton
                    type="permanent"
                    productId={pack.id}
                    returnPath={returnPath}
                    className="mt-3 w-full"
                  >
                    Buy {pack.label}
                  </CheckoutButton>
                </div>
              ))}
            </div>
          ) : (
            <p className="rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground">
              Credit packs are temporarily unavailable.{" "}
              <Link href="/settings/billing" className="underline underline-offset-3 hover:text-foreground">
                Open billing
              </Link>
              .
            </p>
          )}
        </div>

        <DialogFooter className="sticky bottom-0 z-10 mt-5 -mx-4 -mb-4 border-t bg-popover/95 backdrop-blur sm:justify-between">
          <Link
            href="/settings/billing"
            className="inline-flex items-center justify-center rounded-lg px-1 py-2 text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
          >
            View all plan options
          </Link>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="rounded-lg border border-border px-3 py-2 text-sm font-medium hover:bg-accent"
          >
            Not now
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/**
 * The business rail's billing prompt.
 *
 * A free account is always offered a plan. A paid account with a healthy
 * balance is offered credit packs; a paid account near the floor is told it is
 * running low and can choose either. Everything opens in-place so a founder
 * can buy without losing the business page they were working on.
 */
export function BusinessBillingCard() {
  const pathname = usePathname() ?? "/settings/billing"
  const { session, isLoading } = useSession()
  const [open, setOpen] = useState(false)

  const available = session?.credits.available ?? 0
  const hasPaidPlan = (session?.credits.allowance ?? 0) > 0
  const mode = billingModeFor({ hasPaidPlan, available })

  const { data, error, isLoading: billingLoading } = useSWR<BillingOverview>(
    open ? "/api/billing/overview" : null,
    jsonFetcher,
  )

  if (isLoading) return <Skeleton className="h-[92px] w-full rounded-2xl" />
  if (!session) return null

  const plans = (data?.plans ?? [])
    .filter((plan) => plan.active && !plan.custom && plan.priceUSD > 0)
    .sort((a, b) => Number(Boolean(b.popular)) - Number(Boolean(a.popular)) || a.priceUSD - b.priceUSD)
  const packs = data?.packs ?? []
  const activePlanId = data?.activeCommercialPlanId ?? data?.subscription?.planId ?? null

  return (
    <>
      <BusinessBillingPrompt mode={mode} available={available} onOpen={() => setOpen(true)} />
      <BusinessBillingDialog
        open={open}
        onOpenChange={setOpen}
        mode={mode}
        available={available}
        plans={plans}
        packs={packs}
        activePlanId={activePlanId}
        currentPeriodEnd={data?.subscription?.currentPeriodEnd ?? null}
        businessCount={data?.businessCount}
        welcomeBonusCredits={data?.welcomeBonusCredits}
        loading={billingLoading}
        failed={Boolean(error)}
        returnPath={pathname}
        initialTab={mode === "add_credits" ? "packs" : "plans"}
      />
    </>
  )
}
