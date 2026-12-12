import Link from "next/link"
import { Globe, PenLine, Rocket, ShieldQuestion } from "lucide-react"

import { BusinessSummaryHeader } from "@/components/connected-business/business-summary-header"
import {
  AnalyticsSummaryCard,
  BuilderSummaryCard,
  ConnectionSummaryCard,
  SeoSummaryCard,
} from "@/components/connected-business/overview-dashboard"
import { EmptyPanel, SectionCard } from "@/components/connected-business/page-ui"
import { BusinessProfile } from "@/components/existing-business/business-profile"
import { Button, buttonVariants } from "@/components/ui/button"
import { getProductComparison } from "@/lib/analytics/product/service"
import type { ProductComparison } from "@/lib/analytics/product/insights"
import { emptyProductSummary, type ProductSummary } from "@/lib/analytics/product/summary"
import { requireBusinessAccess } from "@/lib/business/access"
import { userActor } from "@/lib/business/permissions"
import { builderDashboard, type BuilderDashboard } from "@/lib/connected-business/builders/service"
import { businessPageContext } from "@/lib/connected-business/page-context"
import { businessBaseRef } from "@/lib/connected-business/surface"
import { listProjectDomains } from "@/lib/domain/service"
import { businessSteps } from "@/lib/existing-business/steps"
import { buildIntakeView } from "@/lib/existing-business/view"
import { isSeoAuditEnabledForUser } from "@/lib/marketing/feature-flags"
import { getLatestSeoAudit } from "@/lib/marketing/seo/service"
import type { SeoAuditDoc } from "@/lib/types/db"
import { cn } from "@/lib/utils"

export const dynamic = "force-dynamic"

/**
 * The connected business's home.
 *
 * While setup is unfinished it is the existing onboarding stepper — assessment,
 * domain proof, connection — rendered inside the business workspace. Once all
 * three steps are done the stepper moves to `/connection` and this page becomes
 * a dashboard: the four surfaces a founder checks daily (analytics, the SEO
 * audit, the coding agents and the connection), each summarised in its own
 * page's language with a link into the full read.
 */
export default async function BusinessOverviewPage({
  params,
}: {
  params: Promise<{ businessId: string }>
}) {
  const { businessId } = await params
  const { user, business, anchor, project } = await businessPageContext(businessId, "business.read")

  if (!anchor || !project) return <NoAnchorYet businessId={business.id} />

  const domains = await listProjectDomains(anchor.projectId)
  const view = buildIntakeView(project, domains)
  const { steps, current } = businessSteps(view)
  const setupComplete = current === -1
  const doneCount = steps.filter((step) => step.done).length
  const readingPages = project.intake?.website?.reading?.pages
  const pagesRead = Array.isArray(readingPages) ? readingPages.length : 0
  const hostname = view.domain.hostname ?? view.website.url?.replace(/^https?:\/\//, "").replace(/\/$/, "")
  const domainVerified = view.domain.verified
  const hasAssessment = Boolean(view.assessment.result)

  const canReadGrowth = await requireBusinessAccess({
    businessId: business.id,
    actor: userActor(user.id),
    permission: "growth.read",
  })
    .then(() => true)
    .catch(() => false)
  const canPublishGrowth = await requireBusinessAccess({
    businessId: business.id,
    actor: userActor(user.id),
    permission: "growth.publish",
  })
    .then(() => true)
    .catch(() => false)
  const canManageIntegrations = await requireBusinessAccess({
    businessId: business.id,
    actor: userActor(user.id),
    permission: "integrations.manage",
  })
    .then(() => true)
    .catch(() => false)
  const canManageBusiness = await requireBusinessAccess({
    businessId: business.id,
    actor: userActor(user.id),
    permission: "business.manage",
  })
    .then(() => true)
    .catch(() => false)
  const seoEnabled = isSeoAuditEnabledForUser(user.id, user.featurePreferences)
  const builderEligible = domainVerified && canManageIntegrations

  // A summary is only fetched for a member allowed to read it, and only once the
  // setup stepper is gone. Each read fails soft so one slow surface never takes
  // the whole dashboard down.
  let analyticsSummary: ProductSummary = emptyProductSummary(30)
  let analyticsComparison: ProductComparison | null = null
  let seoAudit: SeoAuditDoc | null = null
  let builder: BuilderDashboard | null = null
  if (setupComplete) {
    const [analyticsResult, seoResult, builderResult] = await Promise.all([
      canReadGrowth ? getProductComparison(project.id, 30).catch(() => null) : Promise.resolve(null),
      canReadGrowth && seoEnabled ? getLatestSeoAudit(project.id).catch(() => null) : Promise.resolve(null),
      builderEligible
        ? builderDashboard({ businessId: business.id, actor: userActor(user.id) }).catch(() => null)
        : Promise.resolve(null),
    ])
    analyticsSummary = analyticsResult?.current ?? emptyProductSummary(30)
    analyticsComparison = analyticsResult?.comparison ?? null
    seoAudit = seoResult
    builder = builderResult
  }

  return (
    <div className="flex flex-col gap-6">
      <BusinessSummaryHeader
        title="Overview"
        description={
          setupComplete
            ? "All three steps are done. Your co-founder can see this business now — ask it anything, or open the read behind its advice."
            : `${doneCount} of ${steps.length} steps done. Finish this one and the next opens on its own.`
        }
        industry={business.industry}
        hostname={hostname}
        domainVerified={domainVerified}
        connected={view.connection.status === "verified"}
        objectives={view.objectives.map((objective) => objective.label)}
        firstReadHref={view.assessment.result ? `/business/${business.id}/seo-conversion-audit` : undefined}
        connectionHref={setupComplete ? `/business/${business.id}/connection` : undefined}
      />

      {setupComplete ? (
        <>
          <div className={cn("grid items-start gap-4", builderEligible ? "lg:grid-cols-2" : undefined)}>
            <SectionCard
              icon={Rocket}
              title="Onboard your application or business"
              description="A guided path that takes Atai from connected to genuinely useful — analytics, a site audit, your first campaign and more. Your progress is saved as you go."
              actions={
                <Link href={`/business/${business.id}/onboarding`} className={buttonVariants({ size: "sm" })}>
                  Start onboarding
                </Link>
              }
            />
            {builderEligible ? (
              <BuilderSummaryCard dashboard={builder} href={`/business/${business.id}/builder`} />
            ) : null}
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            {canReadGrowth ? (
              <SeoSummaryCard
                audit={seoAudit}
                summary={analyticsSummary}
                enabled={seoEnabled}
                pagesRead={pagesRead}
                assessedAt={view.assessment.generatedAt ?? null}
                href={`/business/${business.id}/seo-conversion-audit`}
              />
            ) : null}

            <div className={cn("min-w-0", canReadGrowth ? undefined : "lg:col-span-2")}>
              <ConnectionSummaryCard
                connection={view.connection}
                domainVerified={domainVerified}
                pagesRead={pagesRead}
                hasAssessment={hasAssessment}
                href={`/business/${business.id}/connection`}
              />
            </div>
          </div>

          {canReadGrowth ? (
            <AnalyticsSummaryCard
              summary={analyticsSummary}
              comparison={analyticsComparison}
              href={`/business/${business.id}/analytics`}
            />
          ) : null}

          {canPublishGrowth ? (
            <SectionCard
              icon={PenLine}
              title="Studio"
              description="Create copy, emails, social posts, images, voiceovers and videos in your own voice. Publish any result to your connected social accounts from the result panel."
              actions={
                <Link href={`/business/${business.id}/growth/studio`} className={buttonVariants({ size: "sm" })}>
                  Open Studio
                </Link>
              }
            />
          ) : null}
        </>
      ) : null}

      {setupComplete ? null : (
        <BusinessProfile
          projectId={anchor.projectId}
          initialView={view}
          base={businessBaseRef(business.id)}
          apiBase={`/api/businesses/${business.id}`}
          costUrl={`/api/billing/business-connect?businessId=${business.id}`}
          engineSettingsNext={`/business/${business.id}`}
          hideHeader
          readOnly={!canManageBusiness}
        />
      )}

      {canManageIntegrations && !domainVerified ? (
        <SectionCard
          icon={ShieldQuestion}
          title="Connect your coding agent"
          description="Unlocks after the website or domain is proved. Atai will not send work to a builder for a business it has not proved you own."
          actions={
            <Button variant="outline" size="sm" disabled>
              Locked until domain is proved
            </Button>
          }
        />
      ) : null}
    </div>
  )
}

/**
 * A business with no anchor project has nothing to read yet. It is not an
 * error: it is a business that was added by name, before a site was connected.
 */
function NoAnchorYet({ businessId }: { businessId: string }) {
  return (
    <EmptyPanel
      icon={Globe}
      title="Connect the site this business runs on"
      description="Once the address is connected and proved, Atai can read it, tell you what to fix first, and help you market and grow — without touching your codebase."
      action={
        <>
          <Link href="/new/existing" className={buttonVariants()}>
            Connect an existing business
          </Link>
          <Link href={`/business/${businessId}/applications`} className={buttonVariants({ variant: "outline" })}>
            See applications
          </Link>
        </>
      }
    />
  )
}
