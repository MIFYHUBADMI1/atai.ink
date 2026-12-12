import { redirect } from "next/navigation"
import Link from "next/link"
import { ShieldQuestion } from "lucide-react"

import { requireBusinessAccess } from "@/lib/business/access"
import { OnboardingHero } from "@/components/connected-business/onboarding-hero"
import { OnboardingRoadmapView } from "@/components/connected-business/onboarding-roadmap"
import { EmptyPanel } from "@/components/connected-business/page-ui"
import { buttonVariants } from "@/components/ui/button"
import { businessPageContext } from "@/lib/connected-business/page-context"
import { auditableSiteUrl } from "@/lib/connected-business/site-url"
import { growthPackageOverview } from "@/lib/connected-business/growth-packages"
import { buildOnboardingRoadmap } from "@/lib/connected-business/onboarding-roadmap"
import { onboardingCompletedStepIds } from "@/lib/connected-business/onboarding"
import { hasSubmittedContribution } from "@/lib/blog/contributions"
import { hasAnalyticsEvents } from "@/lib/analytics/product/service"
import { listProjectDomains } from "@/lib/domain/service"
import { businessSteps } from "@/lib/existing-business/steps"
import { buildIntakeView } from "@/lib/existing-business/view"
import { getLatestSeoAudit } from "@/lib/marketing/seo/service"
import { getAppUrl } from "@/lib/env"

export const dynamic = "force-dynamic"

/**
 * The post-connection "Getting started" roadmap.
 *
 * It only exists once the three setup steps are done — a business that has not
 * proved its domain or run the handshake belongs on the overview, where the
 * stepper is. Completion is derived from real evidence: the connection for step
 * 1, and a recorded analytics event (or an explicit mark) for step 2.
 */
export default async function BusinessOnboardingPage({
  params,
}: {
  params: Promise<{ businessId: string }>
}) {
  const { businessId } = await params
  const { user, business, anchor, project, actor } = await businessPageContext(businessId, "business.read")

  if (!anchor || !project) redirect(`/business/${business.id}`)

  const canManageSetup = await requireBusinessAccess({
    businessId: business.id,
    actor,
    permission: "business.manage",
  })
    .then(() => true)
    .catch(() => false)

  if (!canManageSetup) {
    return (
      <EmptyPanel
        icon={ShieldQuestion}
        title="Setup is managed by the owner"
        description="You can read the business, its applications and its reports. Only the owner can install analytics, issue keys or mark setup steps complete."
        action={
          <Link href={`/business/${business.id}`} className={buttonVariants()}>
            Back to overview
          </Link>
        }
      />
    )
  }

  const domains = await listProjectDomains(anchor.projectId)
  const view = buildIntakeView(project, domains)
  const { current, steps } = businessSteps(view)

  if (current !== -1) {
    const nextStep = steps[current]
    return (
      <EmptyPanel
        icon={ShieldQuestion}
        title="Finish setup before onboarding"
        description={`Getting started opens once the three setup steps are done. Next up: ${nextStep.title.toLowerCase()} — ${nextStep.requirement}`}
        action={
          <Link href={`/business/${business.id}`} className={buttonVariants()}>
            Go to setup
          </Link>
        }
      />
    )
  }

  // Step 2 is done once Atai has actually recorded an analytics event, or the
  // founder marked it complete by hand. A key alone is not evidence of a visit.
  const analyticsReady = await hasAnalyticsEvents(project.id).catch(() => false)
  const seoLatest = await getLatestSeoAudit(project.id).catch(() => null)
  const seoReady = seoLatest?.status === "completed"
  // A submitted post is evidence the growth step was acted on; a bought package
  // is the other signal. A draft nobody finished is not evidence.
  const firstPostReady = await hasSubmittedContribution(business.id).catch(() => false)
  const markedStepIds = onboardingCompletedStepIds(business)
  // Step 4 needs a package before it can open the studio. A member without
  // `growth.read` is not a broken page, so a refusal simply falls back to the
  // in-place store, which says the same thing when it opens.
  const growth = await growthPackageOverview({ businessId: business.id, actor }).catch(() => null)
  // A paid package of either kind is the commitment step 4 asks for: the SEO
  // package buys the blog work, the ad package starts the campaign. Both appear
  // in `promotions`, so one check covers the two stores.
  const growthPackageReady = Array.isArray(growth?.promotions) && growth.promotions.length > 0
  const site = await auditableSiteUrl(project, business.id)
  const canBuy = project.userId === user.id
  const roadmap = buildOnboardingRoadmap({
    analyticsReady,
    seoReady,
    firstPostReady,
    growthPackageReady,
    completedStepIds: markedStepIds,
  })
  // Undo only applies to a hand-marked step. Once events exist, the evidence
  // keeps the step complete, so offering "not complete" would be a lie.
  const canUnmarkAnalytics = markedStepIds.includes("analytics") && !analyticsReady

  return (
    <div className="flex flex-col gap-6">
      <OnboardingHero completed={roadmap.completed} total={roadmap.total} />
      <OnboardingRoadmapView
        businessId={business.id}
        roadmap={roadmap}
        apiBaseUrl={getAppUrl()}
        canUnmarkAnalytics={canUnmarkAnalytics}
        growth={growth}
        businessName={business.name}
        siteUrl={site?.url ?? null}
        canBuy={canBuy}
      />
    </div>
  )
}
