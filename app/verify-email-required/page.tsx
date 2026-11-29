import type { Metadata } from "next"
import { redirect } from "next/navigation"

import { EmailVerificationGate } from "@/components/auth/email-verification-gate"
import { getCurrentUser } from "@/lib/auth/session"

export const dynamic = "force-dynamic"

export const metadata: Metadata = {
  title: "Verify your email — Atai",
  description: "Verify your email address to unlock your Atai workspace.",
  robots: { index: false, follow: false },
}

function safeNext(raw: string | string[] | undefined): string {
  const value = Array.isArray(raw) ? raw[0] : raw
  if (!value || !value.startsWith("/") || value.startsWith("//")) return "/dashboard"
  return value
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
  const next = safeNext(params.next)
  const user = await getCurrentUser()
  if (!user) redirect(`/login?next=${encodeURIComponent(next)}`)
  if (user.emailVerified) redirect(next)

  return <EmailVerificationGate email={user.email} provider={user.authProvider} next={next} />
}
