/**
 * The client half of the onboarding plan gate. Billing, account security and
 * public community surfaces stay reachable while a founder is choosing a
 * plan; every workspace surface is locked.
 */
const EXEMPT_PREFIXES = [
  "/dashboard",
  "/settings",
  "/account",
  "/pricing",
  "/explore",
  "/feature-requests",
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
  "/verify-email",
  "/confirm-email-change",
] as const

export function planGateExemptPath(path: string): boolean {
  const clean = path.split("?")[0]?.split("#")[0] || "/"
  return EXEMPT_PREFIXES.some((prefix) => clean.startsWith(prefix))
}

/**
 * The server decides whether a plan is required (`/api/me` → `planRequired`);
 * the client only applies the path exemptions. It must never infer a plan from
 * a plan id or a credit allowance.
 */
export function needsPlanGate(input: { planRequired: boolean; path: string }): boolean {
  return input.planRequired && !planGateExemptPath(input.path)
}
