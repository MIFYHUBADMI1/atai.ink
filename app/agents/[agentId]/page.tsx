import type { Metadata } from "next"
import { notFound, redirect } from "next/navigation"

import { AgentDetailWorkspace } from "@/components/agents/agents-workspace"
import { DashboardShell } from "@/components/dashboard/dashboard-shell"
import { getCurrentUser } from "@/lib/auth/session"
import { getAgentDetailView } from "@/lib/agents/service"

export const metadata: Metadata = {
  title: "Agent - Atai",
  description: "One autonomous agent, its reports and its run history.",
}

export const dynamic = "force-dynamic"

export default async function AgentPage({ params }: { params: Promise<{ agentId: string }> }) {
  const user = await getCurrentUser()
  if (!user) redirect("/login?next=/agents")
  if (!user.emailVerified) redirect("/verify-email-required?next=/agents")

  const { agentId } = await params
  const detail = await getAgentDetailView(user.id, agentId)
  if (!detail) notFound()

  return (
    <DashboardShell title="Agents">
      <AgentDetailWorkspace initial={detail} />
    </DashboardShell>
  )
}
