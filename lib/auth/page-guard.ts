import { redirect } from "next/navigation"

import { getCurrentUser } from "@/lib/auth/session"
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
