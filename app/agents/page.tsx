import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { Bot } from "lucide-react"

import { AgentsWorkspace } from "@/components/agents/agents-workspace"
import { LockedFeaturePage } from "@/components/billing/locked-feature"
import { DashboardShell } from "@/components/dashboard/dashboard-shell"
import { getCurrentUser } from "@/lib/auth/session"
import { getAgentsPageData } from "@/lib/agents/service"

export const metadata: Metadata = {
  title: "Autonomous agents - Atai",
  description: "Start, scout, optimize, watch and brief agents that work without a prompt.",
}

export const dynamic = "force-dynamic"

export default async function AgentsPage() {
  const user = await getCurrentUser()
  if (!user) redirect("/login?next=/agents")
  if (!user.emailVerified) redirect("/verify-email-required?next=/agents")

  const initial = await getAgentsPageData(user.id)
  // A plan-denied founder sees a sealed cover, never the workspace. The server
  // has already withheld the rows; this only decides which surface to render.
  const locked = initial.enabled && Boolean(initial.planDenied)

  return (
    <DashboardShell title="Agents">
      {locked ? (
        <div className="px-4 py-6 sm:px-6 sm:py-10 lg:px-10">
          <LockedFeaturePage
            feature="Autonomous agents"
            requiredPlan="Scale"
            icon={Bot}
            primaryHref="/settings/billing"
            primaryLabel="Unlock with Scale"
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
