/**
 * Atai — Published price book (Phase A1).
 *
 * Monetary values are stored and compared in INTEGER MINOR UNITS (USD cents).
 * The amounts are DERIVED from the single plan catalog
 * (`lib/billing/catalog/plans.ts`) and the legacy renewal catalog
 * (`lib/billing/config.ts`) so a price is written once.
 *
 * A price change publishes a NEW `PRICE_BOOK_VERSION`; existing subscriptions
 * keep the version they purchased.
 *
 * @module lib/billing/entitlements/price-book
 */

import type { BillingInterval } from "@/lib/billing/billing-types"
import { LEGACY_SUBSCRIPTION_PLANS } from "@/lib/billing/config"
import { PLAN_DEFINITIONS, PLAN_ORDER } from "@/lib/billing/catalog/plans"

export const PRICE_BOOK_VERSION = "PRICE_BOOK_V2"
/**
 * Marker for a price reconstructed from a pre-versioning subscription record.
 * It is a real published version (seeded by `versions.ts`) whose entries are
 * empty because the original purchase predates the price book; the amount is
 * taken from the record's own stored `priceUSD`.
 */
export const PRICE_BOOK_PRE_VERSIONING = "PRICE_BOOK_PRE_VERSIONING"
export const PRICE_BOOK_CURRENCY = "USD"

/**
 * Boundary conversion for a USD value. Decimal-string formatting (not float
 * arithmetic) keeps the result exact for the values these catalogs contain.
 */
export function legacyUsdToMinorUnits(value: number): number {
  if (!Number.isFinite(value) || value < 0) return 0
  const [whole, fraction = ""] = value.toFixed(2).split(".")
  return Number(whole) * 100 + Number(fraction.padEnd(2, "0").slice(0, 2))
}

/** Commercial plan catalog, integer cents. Derived from the plan catalog. */
export const COMMERCIAL_PRICE_BOOK_MINOR: Record<string, Record<BillingInterval, number | null>> =
  Object.fromEntries(
    PLAN_ORDER.map((id) => {
      const pricing = PLAN_DEFINITIONS[id].pricing
      return [
        id,
        {
          monthly: pricing.monthly === null ? null : legacyUsdToMinorUnits(pricing.monthly),
          annual: pricing.annual === null ? null : legacyUsdToMinorUnits(pricing.annual),
        },
      ]
    }),
  )

/** Legacy six-plan catalog, integer cents. Derived from the renewal catalog. */
export const LEGACY_PRICE_BOOK_MINOR: Record<string, number> = Object.fromEntries(
  LEGACY_SUBSCRIPTION_PLANS.map((plan) => [plan.id, legacyUsdToMinorUnits(plan.priceUSD)]),
)

/** Price for a commercial plan + interval, or undefined when not published. */
export function commercialPriceMinor(
  planId: string,
  interval: BillingInterval,
): number | undefined {
  return COMMERCIAL_PRICE_BOOK_MINOR[planId]?.[interval] ?? undefined
}

/** Price for a legacy plan, or undefined when the id is unknown. */
export function legacyPriceMinor(planId: string): number | undefined {
  return LEGACY_PRICE_BOOK_MINOR[planId]
}
