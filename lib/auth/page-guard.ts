import { redirect } from "next/navigation"

import { getCurrentUser } from "@/lib/auth/session"
import { userNeedsOnboardingPlan } from "@/lib/onboarding/access"
import type { UserDoc } from "@/lib/types/db"

/**
 * Server-page guard for internal surfaces: signed-out visitors go to login,
 * signed-in but unverified accounts go to the verification gate. API routes
 * enforce the same rule through `requireUser()`; this is the page-level half.
 */
export async function requireVerifiedPage(next: string): Promise<UserDoc> {
  const user = await getCurrentUser()
  if (!user) redirect(`/login?next=${encodeURIComponent(next)}`)
  if (!user.emailVerified) redirect(`/verify-email-required?next=${encodeURIComponent(next)}`)
  return user
}

/**
 * Workspace pages add the onboarding plan gate to the verified-page guard.
 * Account settings keep using `requireVerifiedPage`, because billing and
 * security must stay reachable while a founder is choosing a plan.
 */
export async function requireOnboardedPage(next: string): Promise<UserDoc> {
  const user = await requireVerifiedPage(next)
  await redirectIfPlanlessPage(user)
  return user
}

/** For pages that also serve signed-out visitors and only need the plan gate
 * once a user is present. */
export async function redirectIfPlanlessPage(user: UserDoc): Promise<void> {
  if (await userNeedsOnboardingPlan(user)) redirect("/dashboard?mission=1")
}
