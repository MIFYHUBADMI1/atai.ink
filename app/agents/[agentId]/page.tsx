import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { after } from "next/server"

import { AgentDetailWorkspace } from "@/components/agents/agents-workspace"
import { LockedFeaturePage } from "@/components/billing/locked-feature"
import { DashboardShell } from "@/components/dashboard/dashboard-shell"
import { requireOnboardedPage } from "@/lib/auth/page-guard"
import {
  agentPlanDenial,
  getAgentDetailView,
  isAutonomousAgentsEnabled,
  runAgentSweep,
} from "@/lib/agents/service"
import { AGENT_BOT_ICON_URL } from "@/lib/agents/labels"
import { getAgentPlanPresentation, type AgentPlanPresentation } from "@/lib/agents/plan-presentation"

export const metadata: Metadata = {
  title: "Agent - Atai",
  description: "One autonomous agent, its reports and its run history.",
}

export const dynamic = "force-dynamic"
// The sweep runs after the response; give it the same ceiling as the API.
export const maxDuration = 300

function LockedAgentsPage({ note, plan }: { note?: string; plan: AgentPlanPresentation }) {
  return (
    <DashboardShell title="Agents">
      <div className="px-4 py-6 sm:px-6 sm:py-10 lg:px-10">
        <LockedFeaturePage
          feature="Autonomous agents"
          requiredPlan={plan.requiredPlan}
          plans={plan.plans}
          currentPlan={plan.currentPlan}
          iconSrc={AGENT_BOT_ICON_URL}
          primaryHref="/settings/billing"
          primaryLabel={`Unlock with ${plan.requiredPlan}`}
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
  const user = await requireOnboardedPage("/agents")

  after(() => runAgentSweep({ limit: 2 }))
  // Gate before loading the agent: a locked plan must not receive its rows.
  const planDenied = isAutonomousAgentsEnabled() ? await agentPlanDenial(user.id) : null
  if (planDenied) return <LockedAgentsPage plan={await getAgentPlanPresentation(user.id)} />

  after(() => runAgentSweep({ limit: 2 }))
  const { agentId } = await params
  const { run } = await searchParams
  const detail = await getAgentDetailView(user.id, agentId)
  if (!detail) notFound()
  // A per-kind denial is still a locked plan: never ship the agent's rows.
  if (detail.planDenied) {
    return <LockedAgentsPage note={detail.planDenied} plan={await getAgentPlanPresentation(user.id)} />
  }

  return (
    <DashboardShell title="Agents">
      <AgentDetailWorkspace initial={detail} initialRunId={typeof run === "string" ? run : undefined} />
    </DashboardShell>
  )
}
