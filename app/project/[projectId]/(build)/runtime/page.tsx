import { requireOwnedProject } from "@/lib/workspace/require-owned-project"
import { userHasRealBusiness } from "@/lib/dashboard/business-access"
import { BusinessLockedForProject } from "@/components/workspace/business-locked"
import { DashboardShell } from "@/components/dashboard/dashboard-shell"
import { PlanFeatureGate } from "@/components/billing/plan-feature-gate"
import { authorizeRuntimeApi, authorizeSdk, entitlementDenial } from "@/lib/billing/entitlements/require"
import { RuntimeOverviewClient } from "@/components/runtime-control/overview-client"

export default async function RuntimeOverviewPage({
  params,
}: {
  params: Promise<{ projectId: string }>
}) {
  const { projectId } = await params
  const project = await requireOwnedProject(projectId, `/project/${projectId}/runtime`)
  if (!(await userHasRealBusiness(project.userId))) return <BusinessLockedForProject section="Runtime" projectId={project.id} />
  const planDenied =
    entitlementDenial(await authorizeRuntimeApi(project.userId)) ??
    entitlementDenial(await authorizeSdk(project.userId))
  if (planDenied) {
    return (
      <DashboardShell title={project.name} projectId={project.id}>
        <PlanFeatureGate
          title="Runtime access is not included on this plan"
          description={planDenied.message}
          requiredPlan="a higher plan"
          feature="Runtime API"
        />
      </DashboardShell>
    )
  }
  return <RuntimeOverviewClient projectId={projectId} />
}
