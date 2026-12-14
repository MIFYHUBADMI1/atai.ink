import { redirect } from "next/navigation"
import { after } from "next/server"
import { Bot } from "lucide-react"

import { LockedSection } from "@/components/billing/locked-feature"
import { AnalyticsConsentCard } from "@/components/connected-business/analytics-consent-card"
import { BusinessAgentsPanel } from "@/components/connected-business/business-agents"
import { PageHero } from "@/components/connected-business/page-ui"
import { getAgentsPageData, runAgentSweep } from "@/lib/agents/service"
import { businessPageContext } from "@/lib/connected-business/page-context"
import { readAnalyticsConsent } from "@/lib/analytics/consent"

export const dynamic = "force-dynamic"
// The sweep runs after the response; give it the same ceiling as the API.
export const maxDuration = 300

export default async function BusinessAgentsPage({
  params,
}: {
  params: Promise<{ businessId: string }>
}) {
  const { businessId } = await params
  const { user, business, anchor, project } = await businessPageContext(businessId, "business.read")
  if (!anchor || !project) redirect(`/business/${business.id}`)

  // Agents belong to the account that owns the anchor project, not to the
  // teammate reading this page. The owner gets the controls; a member reads.
  const ownerId = project.userId
  if (!ownerId) redirect(`/business/${business.id}`)

  after(() => runAgentSweep({ limit: 2 }))
  const data = await getAgentsPageData(ownerId, { projectId: project.id })
  const consent = readAnalyticsConsent(project)

  return (
    <div className="flex flex-col gap-5">
      <PageHero
        eyebrow="Autonomous agents"
        title="A team that reads your business"
        description="Agents work without a prompt. They read this business on a schedule, share what they find, and propose work for you to approve."
      />
      {data.planDenied ? (
        <LockedSection
          feature="Autonomous agents"
          requiredPlan="Scale"
          icon={Bot}
          description={data.planDenied}
          primaryHref={`/business/${business.id}/plan`}
          primaryLabel="See plans"
        />
      ) : (
        <>
          <AnalyticsConsentCard
            businessId={business.id}
            initialEnabled={consent.enabled}
            canManage={ownerId === user.id}
          />
          <BusinessAgentsPanel businessId={business.id} initial={{ ...data, canManage: ownerId === user.id }} />
        </>
      )}
    </div>
  )
}
