import { DashboardShell } from "@/components/dashboard/dashboard-shell"
import { PlanFeatureGate } from "@/components/billing/plan-feature-gate"
import { IntelligenceOverviewView } from "@/components/intelligence/overview-view"
import { getIntelligenceOverview } from "@/lib/intelligence/overview"
import { getCurrentUser } from "@/lib/auth/session"
import { requireOwnedProject } from "@/lib/workspace/require-owned-project"
import { userHasRealBusiness } from "@/lib/dashboard/business-access"
import { BusinessLockedForProject } from "@/components/workspace/business-locked"
import { authorizeBI, entitlementDenial } from "@/lib/billing/entitlements/require"

/**
 * Application Intelligence Overview route (Phase 1).
 *
 * Authorization is unchanged from every other project page:
 * `requireOwnedProject` session-checks the user and 404s any non-owner with
 * the uniform notFound (no existence leak). Reading this page is free — no
 * credits are charged, nothing is written, nothing is simulated.
 */
export default async function ProjectIntelligencePage({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params
  const project = await requireOwnedProject(projectId, `/project/${projectId}/intelligence`)
  if (!(await userHasRealBusiness(project.userId))) return <BusinessLockedForProject section="Intelligence" projectId={project.id} />
  const planDenied = entitlementDenial(await authorizeBI(project.userId))
  if (planDenied) {
    return (
      <DashboardShell title={project.name} projectId={project.id}>
        <PlanFeatureGate
          title="Application intelligence is not included on this plan"
          description={planDenied.message}
          requiredPlan="Premium Starter"
          feature="Analytics"
        />
      </DashboardShell>
    )
  }

  const overview = await getIntelligenceOverview({ user: { id: (await getCurrentUser())?.id ?? "" }, project })

  return (
    <DashboardShell title={project.name} projectId={project.id}>
      <IntelligenceOverviewView overview={overview} />
    </DashboardShell>
  )
}
