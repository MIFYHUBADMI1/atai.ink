/**
 * Atai — Commercial display + checkout catalog.
 *
 * This is the CUSTOMER-FACING projection of the single plan catalog in
 * `lib/billing/catalog/plans.ts`. Names, taglines, features, availability and
 * prices are derived from there — never redefined here.
 *
 * It deliberately does NOT replace `lib/billing/config.ts`'s
 * `LEGACY_SUBSCRIPTION_PLANS` (renewal attribution for pre-existing Dodo
 * subscriptions). New purchases only ever use this commercial catalog.
 *
 * @module lib/billing/entitlements/commercial-plans
 */

import type { CommercialPlanId } from "./types"
import { POPULAR_PLAN, PROVISIONAL_MONTHLY_CREDITS } from "./catalog"
import {
  PLAN_DEFINITIONS,
  PLAN_ORDER,
  type PlanDefinition,
} from "@/lib/billing/catalog/plans"
import type { PlanAvailability, PurchaseState, SubscriptionPlan } from "@/lib/billing/config"
import { planLimitsFromBase } from "@/lib/billing/plan-limits"

export interface CommercialPlan extends SubscriptionPlan {
  commercialPlanId: CommercialPlanId
  provisionalCredits: boolean
  annualPriceUSD: number | null
  purchaseState: PurchaseState
  availability: PlanAvailability
  /** Dodo product id for the annual billing variant, once provisioned. */
  annualDodoProductId?: string
  /** Annual checkout is purchasable only when the annual product exists. */
  annualPurchaseState: PurchaseState
  /** Approx. annual savings vs. 12× monthly, when annual is offered. */
  annualSavingsPct?: number | null
}

/** Per-plan Dodo product env var. Set by the product owner after provisioning. */
function commercialProductEnvVar(id: CommercialPlanId, cycle: "monthly" | "annual"): string {
  const base = `DODO_COMMERCIAL_PRODUCT_${id.toUpperCase()}`
  return cycle === "annual" ? `${base}_ANNUAL` : base
}

export function getCommercialDodoProductId(
  id: CommercialPlanId,
  cycle: "monthly" | "annual" = "monthly",
  env: NodeJS.ProcessEnv = process.env,
): string | undefined {
  return env[commercialProductEnvVar(id, cycle)] || undefined
}

/** A commercial Dodo product id (monthly OR annual variant) → plan + cycle. */
export function resolveCommercialProduct(
  productId: string | undefined,
  env: NodeJS.ProcessEnv = process.env,
): { plan: CommercialPlan; billingCycle: "monthly" | "annual" } | undefined {
  if (!productId) return undefined
  for (const plan of getCommercialPlans(env)) {
    if (plan.dodoProductId === productId) return { plan, billingCycle: "monthly" }
    if (plan.annualDodoProductId && plan.annualDodoProductId === productId) {
      return { plan, billingCycle: "annual" }
    }
  }
  return undefined
}

/**
 * Canonical Dodo product name for a commercial plan + cycle.
 *
 * The price is part of the name on purpose: it stops the commercial product
 * from ever being name-matched against a legacy product of the same plan
 * name, and a price change creates a new product instead of silently reusing
 * a stale-priced one.
 */
export function commercialProductName(
  plan: Pick<SubscriptionPlan, "name" | "priceUSD" | "annualPriceUSD">,
  cycle: "monthly" | "annual",
): string {
  const price = cycle === "annual" ? plan.annualPriceUSD ?? plan.priceUSD : plan.priceUSD
  return cycle === "annual"
    ? `Atai — ${plan.name} — $${price}/yr`
    : `Atai — ${plan.name} — $${price}/mo`
}

export function commercialProductDescription(
  plan: Pick<SubscriptionPlan, "name" | "mirrorCredits">,
  cycle: "monthly" | "annual",
): string {
  const credits = plan.mirrorCredits.toLocaleString()
  return cycle === "annual"
    ? `${credits} Atai Credits per month, billed yearly. ${plan.name} plan.`
    : `${credits} Atai Credits per month. ${plan.name} plan.`
}

/** Plan display names, derived from the single catalog. */
export const PLAN_NAMES: Record<CommercialPlanId, string> = Object.fromEntries(
  PLAN_ORDER.map((id) => [id, PLAN_DEFINITIONS[id].name]),
) as Record<CommercialPlanId, string>

/** Plan taglines, derived from the single catalog. */
export const PLAN_TAGLINES: Record<CommercialPlanId, string> = Object.fromEntries(
  PLAN_ORDER.map((id) => [id, PLAN_DEFINITIONS[id].tagline]),
) as Record<CommercialPlanId, string>

/** Feature copy, derived from the single catalog. */
const COMMERCIAL_FEATURES: Record<CommercialPlanId, Pick<PlanDefinition, "features" | "notIncluded">> =
  Object.fromEntries(
    PLAN_ORDER.map((id) => [
      id,
      { features: PLAN_DEFINITIONS[id].features, notIncluded: PLAN_DEFINITIONS[id].notIncluded },
    ]),
  ) as Record<CommercialPlanId, Pick<PlanDefinition, "features" | "notIncluded">>

/** Availability flags, derived from the plan base. */
const COMMERCIAL_AVAILABILITY: Record<CommercialPlanId, PlanAvailability> = Object.fromEntries(
  PLAN_ORDER.map((id) => [id, PLAN_DEFINITIONS[id].base.availability]),
) as Record<CommercialPlanId, PlanAvailability>

function annualSavingsPct(monthly: number, annual: number | null): number | null {
  if (!annual || monthly <= 0) return null
  const twelveMo = monthly * 12
  if (twelveMo <= annual) return null
  return Math.round(((twelveMo - annual) / twelveMo) * 100)
}

function buildCommercialPlan(
  id: CommercialPlanId,
  env: NodeJS.ProcessEnv = process.env,
): CommercialPlan {
  const definition = PLAN_DEFINITIONS[id]
  const monthly = definition.pricing.monthly
  const annual = definition.pricing.annual
  const credits = PROVISIONAL_MONTHLY_CREDITS[id]
  const dodoProductId = getCommercialDodoProductId(id, "monthly", env)
  const annualDodoProductId = getCommercialDodoProductId(id, "annual", env)
  const isCustom = definition.custom === true
  const isFree = id === "explorer"

  let purchaseState: PurchaseState
  let annualPurchaseState: PurchaseState
  if (isCustom) {
    purchaseState = "contact"
    annualPurchaseState = "contact"
  } else if (isFree) {
    purchaseState = "available" // signup, not a purchase
    annualPurchaseState = "available"
  } else {
    // Self-serve: checkout creates the Dodo product on demand at the catalog
    // price when the owner has not pre-provisioned one, so a paid plan is
    // never unbuyable.
    purchaseState = "available"
    annualPurchaseState = annual ? "available" : "soon"
  }

  const copy = COMMERCIAL_FEATURES[id]

  return {
    id,
    commercialPlanId: id,
    name: PLAN_NAMES[id],
    tagline: PLAN_TAGLINES[id],
    priceUSD: monthly ?? 0,
    mirrorCredits: credits ?? 0,
    interval: "monthly",
    active: true,
    custom: isCustom || undefined,
    popular: definition.popular || id === POPULAR_PLAN || undefined,
    features: copy.features,
    notIncluded: copy.notIncluded,
    limits: planLimitsFromBase(definition.base, credits),
    dodoProductId,
    purchaseState,
    availability: COMMERCIAL_AVAILABILITY[id],
    provisionalCredits: false,
    annualPriceUSD: annual,
    annualCredits: annual !== null && credits !== null ? credits * 12 : null,
    annualMonths: annual !== null ? 12 : null,
    annualIssuance: annual !== null ? "monthly" : null,
    bonusCredits: null,
    annualDodoProductId,
    annualPurchaseState,
    annualSavingsPct: annualSavingsPct(monthly ?? 0, annual),
    sellable: true,
  }
}

/**
 * The full commercial plan list, in display order.
 *
 * Rebuilt on every call: the plan objects embed the Dodo product ids read from
 * the environment, and a cached copy would keep serving a stale product id for
 * the life of the process.
 */
export function getCommercialPlans(env: NodeJS.ProcessEnv = process.env): CommercialPlan[] {
  return PLAN_ORDER.map((id) => buildCommercialPlan(id, env))
}

export function getCommercialPlanById(
  id: string,
  env: NodeJS.ProcessEnv = process.env,
): CommercialPlan | undefined {
  return getCommercialPlans(env).find((p) => p.id === id)
}

/**
 * Resolve a Dodo product id back to a commercial plan (for webhook attribution).
 * Matches both the monthly and the annual variant.
 */
export function resolveCommercialPlanByDodoProductId(
  productId: string,
  env: NodeJS.ProcessEnv = process.env,
): CommercialPlan | undefined {
  return resolveCommercialProduct(productId, env)?.plan
}

/**
 * Defensive hard-rule-#3 guard. Drops any feature line that names a capability
 * the plan's `availability` marks as not yet launched.
 */
export function filterUnlaunchedFeatures(features: string[], availability: PlanAvailability): string[] {
  const checks: Array<[boolean, RegExp]> = [
    [availability.agents, /agent/i],
    [availability.marketingAutomation, /marketing automation/i],
    [availability.knowledgeBase, /knowledge base/i],
  ]
  return features.filter((feature) => {
    for (const [available, pattern] of checks) {
      if (!available && pattern.test(feature)) return false
    }
    return true
  })
}
