"use client"

import useSWR from "swr"
import { jsonFetcher, useSession } from "@/lib/client/api"
import type { PermanentCreditPack, SubscriptionPlan } from "@/lib/billing/config"

export interface BillingOverview {
  balance: { total: number; subscription: number; permanent: number }
  history: Array<{ id: string; reason: string; creditType: string; createdAt: number; amount: number }>
  subscription: {
    planId: string
    currentPeriodEnd: number | null
    cancelAtPeriodEnd: boolean
    priceUSD?: number | null
    monthlyCredits?: number | null
    billingCycle?: "monthly" | "annual" | null
    annualCredits?: number | null
    annualIssuance?: "monthly" | "upfront" | null
  } | null
  usageAlerts?: {
    creditsNearLimit: boolean
    creditsAtLimit: boolean
    creditUsageRatio: number | null
    businessCapReached: boolean
    businessCapNear: boolean
    warnings: string[]
  } | null
  /** Active plan catalog from the published resolver. */
  plans?: SubscriptionPlan[]
  /** Active permanent-credit catalog from the published resolver. */
  packs?: PermanentCreditPack[]
  /** Whether these plans came from the published database catalog or the code fallback. */
  catalogSource?: "db" | "code"
  catalogResolvedAt?: number
  /** The commercial plan id the user's subscription maps to. */
  activeCommercialPlanId?: string | null
  /** The user's current business count. */
  businessCount?: number
  /** Welcome credits granted on email verification. */
  welcomeBonusCredits?: number
}

/**
 * One read of the billing overview for every settings surface.
 *
 * Both /settings/billing and /settings/billing/compare use this hook, so the
 * cards and the table always show the same database plans. The API is the only
 * source; a failed read stays an error rather than becoming a local plan list.
 */
export function useBillingOverview() {
  const { session, isLoading: sessionLoading } = useSession()
  const { data, error, isLoading, mutate } = useSWR<BillingOverview>(
    session ? "/api/billing/overview" : null,
    jsonFetcher,
  )

  return {
    session,
    sessionLoading,
    data,
    error,
    isLoading,
    refresh: mutate,
  }
}
