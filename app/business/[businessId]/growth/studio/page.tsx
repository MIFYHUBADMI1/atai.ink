import Link from "next/link"

import { FileText, PenLine, Share2 } from "lucide-react"

import { PlanFeatureGate } from "@/components/billing/plan-feature-gate"
import { MarketStudio } from "@/components/marketing/market-studio"
import { PageHero, SectionCard } from "@/components/connected-business/page-ui"
import { buttonVariants } from "@/components/ui/button"
import { marketingStudioDenial } from "@/lib/marketing/studio/access"
import { businessPageContext } from "@/lib/connected-business/page-context"
import { NotConnected } from "@/components/connected-business/not-connected"
import { isStudioWorkspaceEnabled } from "@/lib/marketing/feature-flags"

export const dynamic = "force-dynamic"

export default async function BusinessStudioPage({
  params,
}: {
  params: Promise<{ businessId: string }>
}) {
  const { businessId } = await params
  const { user, business, anchor } = await businessPageContext(businessId, "growth.publish")

  if (!anchor) return <NotConnected businessId={business.id} what="the Studio" />

  const planDenied = await marketingStudioDenial(business.ownerId)
  if (planDenied) {
    return (
      <PlanFeatureGate
        title="The Studio is not included on this plan"
        description={planDenied.message}
        requiredPlan="Premium Starter"
      />
    )
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHero
        eyebrow="Studio"
        title="Create & publish"
        description="Draft posts, pages, images and videos in your own voice, grounded in the copy Atai read from your site. Publish a result to your connected social accounts from the result panel, with an explicit confirmation."
        actions={
          <Link
            href={`/business/${business.id}/onboarding`}
            className="text-xs font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
          >
            ← Back to Getting started
          </Link>
        }
      />

      <SectionCard
        icon={Share2}
        title="Social publishing"
        description="Connect any of the 15 supported networks, then schedule or publish a Studio creation without leaving the Studio. The Social page keeps the full account and post history."
        actions={
          <Link href={`/business/${business.id}/social`} className={buttonVariants({ size: "sm" })}>
            Open Social
          </Link>
        }
      />

      <SectionCard
        icon={FileText}
        title="Blog Studio"
        description="Write a post for the Atai blog. An editor reviews it before it is published, and a post credit is spent when you submit."
        actions={
          <Link href={`/business/${business.id}/growth/studio/blog`} className={buttonVariants({ size: "sm" })}>
            Open the Blog Studio
          </Link>
        }
      />

      {isStudioWorkspaceEnabled(user.id) ? (
        <MarketStudio
          projectId={anchor.projectId}
          projectName={business.name}
          enabled
          apiBase={`/api/businesses/${business.id}/content-studio`}
          socialApiBase={`/api/businesses/${business.id}/social`}
          socialHref={`/business/${business.id}/social`}
          surface="business"
        />
      ) : (
        <SectionCard icon={PenLine} title="Not enabled yet">
          <p className="text-sm leading-6 text-muted-foreground">
            The Studio is not enabled for this account yet. Ask support to turn it on — nothing else in Growth changes
            while it is off.
          </p>
        </SectionCard>
      )}
    </div>
  )
}
