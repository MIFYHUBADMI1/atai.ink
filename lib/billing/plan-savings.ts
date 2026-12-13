/**
 * Pricing arithmetic, in one pure place.
 *
 * The pricing page used to say "1 month free" as a constant while every plan's
 * annual price was an independent catalog value. The only honest label is the
 * one calculated from the two prices the customer is actually charged, and the
 * only honest credit total is the one the catalog actually issues.
 *
 * @module lib/billing/plan-savings
 */

import type { SubscriptionPlan } from "./config"

export interface AnnualPlanSaving {
  monthlyUSD: number
  annualUSD: number
  months: number
  /** What 12 (or `months`) monthly payments would cost. */
  fullTermAtMonthlyUSD: number
  savingUSD: number
  savingPct: number
  /** Exact number of monthly payments saved, to one decimal. */
  monthsFree: number
}

/** The real annual discount, or null when annual billing is not offered. */
export function annualPlanSaving(
  plan: Pick<SubscriptionPlan, "priceUSD" | "annualPriceUSD" | "annualMonths">,
): AnnualPlanSaving | null {
  const monthly = plan.priceUSD
  const annual = plan.annualPriceUSD
  if (!annual || annual <= 0 || monthly <= 0) return null

  const months = plan.annualMonths && plan.annualMonths > 0 ? plan.annualMonths : 12
  const fullTermAtMonthlyUSD = monthly * months
  const savingUSD = Math.max(0, fullTermAtMonthlyUSD - annual)
  const monthsFree = savingUSD / monthly

  return {
    monthlyUSD: monthly,
    annualUSD: annual,
    months,
    fullTermAtMonthlyUSD,
    savingUSD,
    savingPct: fullTermAtMonthlyUSD > 0
      ? Math.round((savingUSD / fullTermAtMonthlyUSD) * 100)
      : 0,
    monthsFree: Math.round(monthsFree * 10) / 10,
  }
}

/** "2 months free" / "1 month free" / "1.5 months free". */
export function formatMonthsFree(months: number): string {
  if (months <= 0) return ""
  const value = Number.isInteger(months) ? String(months) : months.toFixed(1)
  return `${value} month${months === 1 ? "" : "s"} free`
}

export interface PlanCreditSummary {
  monthlyCredits: number
  /** Months in the annual term; 12 when the plan has no explicit value. */
  months: number
  /** monthlyCredits × months — what a plain monthly grant would deliver. */
  expectedAnnualCredits: number
  /** The catalog's annual total, when annual billing is offered. */
  annualCredits: number | null
  /** annualCredits − expectedAnnualCredits, when the annual term is richer. */
  extraAnnualCredits: number
  /** One-time promotional credits included with the purchase. */
  bonusCredits: number
  annualIssuance: "monthly" | "upfront" | null
}

/**
 * The credit side of a plan, from the catalog values only.
 *
 * `annualCredits` is `annualTotalCredits` when the catalog sets one. A catalog
 * that leaves it blank delivers `monthlyGrant × months`, which is the same
 * number the annual sweep grants month by month.
 */
export function planCreditSummary(
  plan: Pick<
    SubscriptionPlan,
    "mirrorCredits" | "annualPriceUSD" | "annualCredits" | "annualMonths" | "annualIssuance" | "bonusCredits"
  >,
): PlanCreditSummary {
  const monthlyCredits = Math.max(0, Math.trunc(plan.mirrorCredits || 0))
  const months = plan.annualMonths && plan.annualMonths > 0 ? plan.annualMonths : 12
  const expectedAnnualCredits = monthlyCredits * months
  const annualCredits = plan.annualPriceUSD
    ? Math.max(0, Math.trunc(plan.annualCredits ?? expectedAnnualCredits))
    : null

  return {
    monthlyCredits,
    months,
    expectedAnnualCredits,
    annualCredits,
    extraAnnualCredits: annualCredits === null
      ? 0
      : Math.max(0, annualCredits - expectedAnnualCredits),
    bonusCredits: Math.max(0, Math.trunc(plan.bonusCredits || 0)),
    annualIssuance: annualCredits === null ? null : plan.annualIssuance ?? "monthly",
  }
}
