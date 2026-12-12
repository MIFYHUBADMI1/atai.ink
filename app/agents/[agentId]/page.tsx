import type { Metadata } from "next"
import { notFound, redirect } from "next/navigation"
import { Bot } from "lucide-react"

import { AgentDetailWorkspace } from "@/components/agents/agents-workspace"
import { LockedFeaturePage } from "@/components/billing/locked-feature"
import { DashboardShell } from "@/components/dashboard/dashboard-shell"
import { getCurrentUser } from "@/lib/auth/session"
import { agentPlanDenial, getAgentDetailView, isAutonomousAgentsEnabled } from "@/lib/agents/service"

export const metadata: Metadata = {
  title: "Agent - Atai",
  description: "One autonomous agent, its reports and its run history.",
}

export const dynamic = "force-dynamic"

function LockedAgentsPage({ note }: { note?: string }) {
  return (
    <DashboardShell title="Agents">
      <div className="px-4 py-6 sm:px-6 sm:py-10 lg:px-10">
        <LockedFeaturePage
          feature="Autonomous agents"
          requiredPlan="Scale"
          icon={Bot}
          primaryHref="/settings/billing"
          primaryLabel="Unlock with Scale"
          note={note}
        />
      </div>
    </DashboardShell>
  )
}

export default async function AgentPage({
  params,
  searchParams,
}: {
  params: Promise<{ agentId: string }>
  searchParams: Promise<{ run?: string | string[] }>
}) {
  const user = await getCurrentUser()
  if (!user) redirect("/login?next=/agents")
  if (!user.emailVerified) redirect("/verify-email-required?next=/agents")

  // Gate before loading the agent: a locked plan must not receive its rows.
  const planDenied = isAutonomousAgentsEnabled() ? await agentPlanDenial(user.id) : null
  if (planDenied) return <LockedAgentsPage />

  const { agentId } = await params
  const { run } = await searchParams
  const detail = await getAgentDetailView(user.id, agentId)
  if (!detail) notFound()
  // A per-kind denial is still a locked plan: never ship the agent's rows.
  if (detail.planDenied) return <LockedAgentsPage note={detail.planDenied} />

  return (
    <DashboardShell title="Agents">
      <AgentDetailWorkspace initial={detail} initialRunId={typeof run === "string" ? run : undefined} />
    </DashboardShell>
  )
}
