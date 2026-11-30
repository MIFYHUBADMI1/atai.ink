import type { Metadata } from "next"
import { redirect } from "next/navigation"

import { EmailVerificationGate } from "@/components/auth/email-verification-gate"
import { getCurrentUser } from "@/lib/auth/session"
import { safeNextPath } from "@/lib/auth/safe-next"

export const dynamic = "force-dynamic"

export const metadata: Metadata = {
  title: "Verify your email — Atai",
  description: "Verify your email address to unlock your Atai workspace.",
  robots: { index: false, follow: false },
}

/**
 * Redirect target for every internal surface an unverified account reaches.
 * It is intentionally outside DashboardShell so it can render without any
 * workspace data or navigation.
 */
export default async function VerifyEmailRequiredPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>
}) {
  const params = await searchParams
  const next = safeNextPath(Array.isArray(params.next) ? params.next[0] : params.next, "/dashboard")
  const user = await getCurrentUser()
  if (!user) redirect(`/login?next=${encodeURIComponent(next)}`)
  if (user.emailVerified) redirect(next)

  return <EmailVerificationGate email={user.email} provider={user.authProvider} next={next} />
}
