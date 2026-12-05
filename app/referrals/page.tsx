import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { getCurrentUser } from "@/lib/auth/session"
import { ReferralDashboard } from "@/components/referral-dashboard"
import { DashboardShell } from "@/components/dashboard/dashboard-shell"

export const metadata: Metadata = {
  title: "Refer & Earn — Atai",
  description: "Invite friends to Atai and earn credits when they become active users.",
  robots: { index: false, follow: false },
}

export default async function ReferralsPage() {
  const user = await getCurrentUser()
  if (!user) redirect("/login?next=%2Freferrals")
  if (!user.emailVerified) redirect("/verify-email-required?next=%2Freferrals")

  return (
    <DashboardShell title="Referrals">
      <ReferralDashboard />
    </DashboardShell>
  )
}
