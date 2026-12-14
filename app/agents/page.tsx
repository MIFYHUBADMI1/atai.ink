import type { Metadata } from "next"
import { after } from "next/server"

import { AgentsWorkspace } from "@/components/agents/agents-workspace"
import { LockedFeaturePage } from "@/components/billing/locked-feature"
import { DashboardShell } from "@/components/dashboard/dashboard-shell"
import { requireOnboardedPage } from "@/lib/auth/page-guard"
import { getAgentsPageData, runAgentSweep } from "@/lib/agents/service"
import { AGENT_BOT_ICON_URL } from "@/lib/agents/labels"
import { getAgentPlanPresentation } from "@/lib/agents/plan-presentation"

export const metadata: Metadata = {
  title: "Autonomous agents - Atai",
  description: "Start, scout, optimize, watch and brief agents that work without a prompt.",
}

export const dynamic = "force-dynamic"
// The sweep runs after the response; give it the same ceiling as the API.
export const maxDuration = 300

export default async function AgentsPage() {
  const user = await requireOnboardedPage("/agents")

  // Opening the page is a recovery point: a due schedule or a queued run must
  // not wait for the daily cron when the founder is already here.
  after(() => runAgentSweep({ limit: 2 }))
  const [initial, plan] = await Promise.all([
    getAgentsPageData(user.id),
    getAgentPlanPresentation(user.id),
  ])
  // A plan-denied founder sees a sealed cover, never the workspace. The server
  // has already withheld the rows; this only decides which surface to render.
  const locked = initial.enabled && Boolean(initial.planDenied)

  return (
    <DashboardShell title="Agents">
      {locked ? (
        <div className="px-4 py-6 sm:px-6 sm:py-10 lg:px-10">
          <LockedFeaturePage
            feature="Autonomous agents"
            requiredPlan={plan.requiredPlan}
            plans={plan.plans}
            currentPlan={plan.currentPlan}
            iconSrc={AGENT_BOT_ICON_URL}
            primaryHref="/settings/billing"
            primaryLabel={`Unlock with ${plan.requiredPlan}`}
            note={
              initial.agentCount > 0
                ? `You already have ${initial.agentCount} agent${initial.agentCount === 1 ? "" : "s"} on this account. They are kept, and nothing new runs until the plan includes them.`
                : undefined
            }
          />
        </div>
      ) : (
        <AgentsWorkspace initial={initial} />
      )}
    </DashboardShell>
  )
}
