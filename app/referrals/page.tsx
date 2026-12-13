import type { Metadata } from "next"
import { requireOnboardedPage } from "@/lib/auth/page-guard"
import { ReferralDashboard } from "@/components/referral-dashboard"
import { DashboardShell } from "@/components/dashboard/dashboard-shell"

export const metadata: Metadata = {
  title: "Refer & Earn — Atai",
  description: "Invite friends to Atai and earn credits when they become active users.",
  robots: { index: false, follow: false },
}

export default async function ReferralsPage() {
  await requireOnboardedPage("/referrals")

  return (
    <DashboardShell title="Referrals">
      <ReferralDashboard />
    </DashboardShell>
  )
}
