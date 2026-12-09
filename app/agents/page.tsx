import type { Metadata } from "next"
import { redirect } from "next/navigation"

import { AgentsWorkspace } from "@/components/agents/agents-workspace"
import { DashboardShell } from "@/components/dashboard/dashboard-shell"
import { getCurrentUser } from "@/lib/auth/session"
import { getAgentsPageData } from "@/lib/agents/service"

export const metadata: Metadata = {
  title: "Autonomous agents - Atai",
  description: "Start, scout and optimize agents that work without a prompt.",
}

export const dynamic = "force-dynamic"

export default async function AgentsPage() {
  const user = await getCurrentUser()
  if (!user) redirect("/login?next=/agents")
  if (!user.emailVerified) redirect("/verify-email-required?next=/agents")

  const initial = await getAgentsPageData(user.id)
  return (
    <DashboardShell title="Agents">
      <AgentsWorkspace initial={initial} />
    </DashboardShell>
  )
}
