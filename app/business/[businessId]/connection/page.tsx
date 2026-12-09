import { redirect } from "next/navigation"
import { PlugZap, ShieldCheck } from "lucide-react"

import { BusinessSummaryHeader } from "@/components/connected-business/business-summary-header"
import { ConnectionDetailsPanel } from "@/components/connected-business/connection-details-panel"
import { SectionCard } from "@/components/connected-business/page-ui"
import { BusinessProfile } from "@/components/existing-business/business-profile"
import { DomainVerification } from "@/components/existing-business/domain-verification"
import { requireBusinessAccess } from "@/lib/business/access"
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
  searchParams,
}: {
  params: Promise<{ businessId: string }>
  searchParams: Promise<{ address?: string }>
}) {
  const { businessId } = await params
  const query = await searchParams
  const { actor, business, anchor, project } = await businessPageContext(businessId, "business.read")

  if (!anchor || !project) redirect(`/business/${business.id}`)

  const domains = await listProjectDomains(anchor.projectId)
  const view = buildIntakeView(project, domains)
  const { current } = businessSteps(view)
  const setupComplete = current === -1
  const hostname = view.domain.hostname ?? view.website.url?.replace(/^https?:\/\//, "").replace(/\/$/, "")
  const canManageBusiness = await requireBusinessAccess({
    businessId: business.id,
    actor,
    permission: "business.manage",
  })
    .then(() => true)
    .catch(() => false)

  return (
    <div className="flex flex-col gap-6">
      <BusinessSummaryHeader
        title="Connection"
        description={
          setupComplete
            ? "The key, the handshake and the live signal that keeps your co-founder working from what actually happens in your business."
            : "Finish the three setup steps here. The key and the handshake unlock once the domain is proved and your application has called Atai."
        }
        industry={business.industry}
        hostname={hostname}
        domainVerified={view.domain.verified}
        connected={view.connection.status === "verified"}
        objectives={view.objectives.map((objective) => objective.label)}
        firstReadHref={view.assessment.result ? `/business/${business.id}/seo-conversion-audit` : undefined}
      />

      {!canManageBusiness ? (
        <p className="rounded-xl border border-border/70 bg-muted/40 px-3 py-2 text-xs leading-relaxed text-muted-foreground">
          You can view this connection. Only the owner can issue a key, prove an address or change the connection.
        </p>
      ) : null}

      {setupComplete ? (
        <fieldset disabled={!canManageBusiness} className="m-0 flex flex-col gap-6 border-0 p-0">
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

          <section id="addresses" className="scroll-mt-24">
            <SectionCard
              icon={ShieldCheck}
              title="Addresses & proofs"
              description="Every subdomain this business runs is verified on its own. Prove an address once and Atai marks every application on it as verified."
            >
              <DomainVerification
                projectId={anchor.projectId}
                apiBase={`/api/businesses/${business.id}`}
                initialDomains={view.domain.records}
                defaultUrl={view.website.url}
                initialAddress={typeof query.address === "string" ? query.address : undefined}
              />
            </SectionCard>
          </section>
        </fieldset>
      ) : (
        <BusinessProfile
          projectId={anchor.projectId}
          initialView={view}
          base={businessBaseRef(business.id)}
          apiBase={`/api/businesses/${business.id}`}
          costUrl={`/api/billing/business-connect?businessId=${business.id}`}
          engineSettingsNext={`/business/${business.id}/connection`}
          hideHeader
          readOnly={!canManageBusiness}
        />
      )}
    </div>
  )
}
