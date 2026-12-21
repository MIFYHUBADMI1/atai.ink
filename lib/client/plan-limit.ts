"use client"

/**
 * One announcement channel for a refused plan action.
 *
 * A server-rendered page can replace itself with the cover, but an action that
 * is refused from the browser (a build, a deploy, a suggestion file, an agent
 * run) has no page to replace. `unwrap` in `lib/client/api.ts` emits this event
 * for any `PLAN_LIMIT` reply, and `PlanLimitDialog` — mounted once in the root
 * layout — shows the same sealed cover over the current page. The founder sees
 * what they were trying to use and where it unlocks, not a bare red toast.
 */
export const PLAN_LIMIT_EVENT = "atai:plan-limit"

/** Failures that end in `_UNAVAILABLE` but describe an outage, a missing
 * service or a plan read that could not be confirmed — not a plan the founder
 * has outgrown. */
const NON_PLAN_CODES = new Set([
  "AI_UNAVAILABLE",
  "DATABASE_UNAVAILABLE",
  "SERVICE_UNAVAILABLE",
  "ENTITLEMENT_UNAVAILABLE",
  "PAYMENT_UNAVAILABLE",
  "PROVIDER_UNAVAILABLE",
])

/**
 * The entitlement layer uses a specific code per capability
 * (`SEO_UNAVAILABLE`, `SUBDOMAIN_NOT_INCLUDED`, …), and some routes pass that
 * code through instead of collapsing it to `PLAN_LIMIT`. The suffix families
 * below are the ones `lib/billing/entitlements/catalog.ts` denies with, so a
 * new capability is covered without touching this file. Credit shortfalls
 * (`INSUFFICIENT_CREDITS`) and rate limits are deliberately not plan limits —
 * they have their own dialogs.
 */
export function isPlanLimitCode(code?: string | null): boolean {
  if (!code) return false
  if (code === "RATE_LIMIT" || code === "RATE_LIMITED" || code === "RATE_LIMIT_EXCEEDED") return false
  // An outage is not a plan. These codes end in `_UNAVAILABLE` too, but the
  // founder's plan is not the reason the action failed — never show the
  // upgrade cover for them.
  if (NON_PLAN_CODES.has(code)) return false
  if (code === "PLAN_LIMIT" || code === "PLAN_REQUIRED" || code === "ENTITLEMENT_DENIED") return true
  if (code === "NO_TEAMS" || code === "BUSINESS_LIMIT_REACHED" || code === "STORAGE_LIMIT_REACHED") return true
  return (
    code.endsWith("_UNAVAILABLE") ||
    code.endsWith("_NOT_LAUNCHED") ||
    code.endsWith("_NOT_INCLUDED") ||
    code.endsWith("_LIMIT")
  )
}

export interface PlanLimitDetail {
  message?: string
  meta?: Record<string, unknown>
}

export function notifyPlanLimit(detail: PlanLimitDetail = {}) {
  if (typeof window === "undefined") return
  window.dispatchEvent(new CustomEvent<PlanLimitDetail>(PLAN_LIMIT_EVENT, { detail }))
}
