/**
 * The balance at or below which a paid account is told it is running low.
 * Shared by the business billing card and the low-credit email sweep so the
 * prompt and the email cannot disagree.
 */
export const LOW_CREDITS_THRESHOLD = 130_000

export type BusinessBillingMode = "upgrade" | "add_credits" | "low_credits"

export function billingModeFor(input: { hasPaidPlan: boolean; available: number }): BusinessBillingMode {
  if (!input.hasPaidPlan) return "upgrade"
  return input.available > LOW_CREDITS_THRESHOLD ? "add_credits" : "low_credits"
}
