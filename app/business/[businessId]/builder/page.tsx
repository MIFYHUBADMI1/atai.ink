import Link from "next/link"
import { ShieldCheck } from "lucide-react"

import { PlanFeatureGate } from "@/components/billing/plan-feature-gate"
import { BuilderBreadcrumb } from "@/components/connected-business/builder-sections"
import { BuilderWorkspace } from "@/components/connected-business/builder-workspace"
import { EmptyPanel } from "@/components/connected-business/page-ui"
import { buttonVariants } from "@/components/ui/button"
import { authorizeSpecialistTeam, entitlementDenial } from "@/lib/billing/entitlements/require"
import { builderDashboard } from "@/lib/connected-business/builders/service"
import { businessPageContext } from "@/lib/connected-business/page-context"
import { requireBusinessAccess } from "@/lib/business/access"
import { listProjectDomains } from "@/lib/domain/service"
import { userActor } from "@/lib/business/permissions"

export const dynamic = "force-dynamic"

/**
 * Connect a coding agent to a connected business.
 *
 * The page is business-addressed and membership-gated. It never exposes the
 * anchor project id, credentials or repository contents to the browser.
 */
export default async function BusinessBuilderPage({ params }: { params: Promise<{ businessId: string }> }) {
  const { businessId } = await params
  const { user, business, project } = await businessPageContext(businessId, "business.read")
  const canManageIntegrations = await requireBusinessAccess({
    businessId: business.id,
    actor: userActor(user.id),
    permission: "integrations.manage",
  })
    .then(() => true)
    .catch(() => false)
  if (!canManageIntegrations) {
    return (
      <EmptyPanel
        icon={ShieldCheck}
        title="Ask an owner to connect a coding agent"
        description="Your role can read this business, but connecting a builder needs the integrations permission. An owner or admin can grant it in Settings."
        action={
          <Link href={`/business/${business.id}`} className={buttonVariants()}>
            Back to Overview
          </Link>
        }
      />
    )
  }

  const domains = project ? await listProjectDomains(project.id) : []
  const domainVerified = domains.some((domain) => domain.status === "verified")
  if (!domainVerified) {
    return (
      <EmptyPanel
        icon={ShieldCheck}
        title="Prove your domain first"
        description="Connecting a coding agent unlocks after the website or domain verification step is complete. Atai will not send work to a builder for a business it has not proved you own."
        action={
          <Link href={`/business/${business.id}`} className={buttonVariants()}>
            Finish verification in Overview
          </Link>
        }
      />
    )
  }
  const planDenied = entitlementDenial(await authorizeSpecialistTeam(business.ownerId))
  if (planDenied) {
    return (
      <PlanFeatureGate
        title="Coding agents are not included on this plan"
        description={planDenied.message}
        requiredPlan="Premium Starter"
      />
    )
  }

  const dashboard = await builderDashboard({
    businessId: business.id,
    actor: userActor(user.id),
    includeRepositoryContext: true,
  })

  return (
    <div className="flex flex-col gap-5 sm:gap-6">
      <BuilderBreadcrumb businessId={business.id} businessName={business.name} />
      <BuilderWorkspace
        businessId={business.id}
        initial={dashboard}
        businessActive={business.status === "active"}
        domainVerified={domainVerified}
      />
    </div>
  )
}
