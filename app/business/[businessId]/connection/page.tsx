import { redirect } from "next/navigation"
import { PlugZap } from "lucide-react"

import { BusinessSummaryHeader } from "@/components/connected-business/business-summary-header"
import { ConnectionDetailsPanel } from "@/components/connected-business/connection-details-panel"
import { SectionCard } from "@/components/connected-business/page-ui"
import { BusinessProfile } from "@/components/existing-business/business-profile"
import { businessPageContext } from "@/lib/connected-business/page-context"
import { businessBaseRef } from "@/lib/connected-business/surface"
import { listProjectDomains } from "@/lib/domain/service"
import { businessSteps } from "@/lib/existing-business/steps"
import { buildIntakeView } from "@/lib/existing-business/view"

export const dynamic = "force-dynamic"

/**
 * The completed setup lives here once the overview stops showing the stepper.
 *
 * The page owns one summary header and then the connection controls. It does
 * not repeat the business header or the full three-step journey: those belong
 * to the overview while setup is unfinished, and to the combined read and audit once it is done.
 */
export default async function BusinessConnectionPage({
  params,
}: {
  params: Promise<{ businessId: string }>
}) {
  const { businessId } = await params
  const { business, anchor, project } = await businessPageContext(businessId, "business.read")

  if (!anchor || !project) redirect(`/business/${business.id}`)

  const domains = await listProjectDomains(anchor.projectId)
  const view = buildIntakeView(project, domains)
  const { current } = businessSteps(view)
  const setupComplete = current === -1
  const pagesRead = project.intake?.website?.reading?.pages.length ?? 0
  const hostname = view.domain.hostname ?? view.website.url?.replace(/^https?:\/\//, "").replace(/\/$/, "")

  return (
    <div className="flex flex-col gap-6">
      <BusinessSummaryHeader
        eyebrow="Connection"
        title={business.name}
        description={
          setupComplete
            ? "The key, the handshake and the live signal that keeps your co-founder working from what actually happens in your business."
            : "Finish the three setup steps here. The key and the handshake unlock once the domain is proved and your application has called Atai."
        }
        logoUrl={business.logoUrl}
        industry={business.industry}
        hostname={hostname}
        domainVerified={view.domain.verified}
        connected={view.connection.status === "verified"}
        lastSeenAt={view.connection.lastSeenAt}
        keyIssuedAt={view.connection.guideIssuedAt}
        pagesRead={pagesRead}
        objectives={view.objectives.map((objective) => objective.label)}
        firstReadHref={view.assessment.result ? `/business/${business.id}/seo-conversion-audit` : undefined}
        askHref={`/cofounder?scope=business&scopeId=${encodeURIComponent(business.id)}`}
      />

      {setupComplete ? (
        <SectionCard
          icon={PlugZap}
          title="Connection details"
          description="Issue a key, run the handshake, and check the live signal. Reissuing a key revokes the previous one."
        >
          <ConnectionDetailsPanel
            projectId={anchor.projectId}
            apiBase={`/api/businesses/${business.id}`}
            connection={view.connection}
            domainVerified={view.domain.verified}
            hostname={view.domain.hostname}
            runtimeLink={{ href: `/business/${business.id}/settings`, label: "Keys & usage" }}
          />
        </SectionCard>
      ) : (
        <BusinessProfile
          projectId={anchor.projectId}
          initialView={view}
          base={businessBaseRef(business.id)}
          apiBase={`/api/businesses/${business.id}`}
          costUrl={`/api/billing/business-connect?businessId=${business.id}`}
          engineSettingsNext={`/business/${business.id}/connection`}
          hideHeader
        />
      )}
    </div>
  )
}
