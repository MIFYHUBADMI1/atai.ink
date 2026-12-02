import Link from "next/link"
import { Compass, Megaphone } from "lucide-react"

import { AdPackages } from "@/components/connected-business/ad-packages"
import { CampaignWorkbench } from "@/components/connected-business/campaign-workbench"
import { NotConnected } from "@/components/connected-business/not-connected"
import { Chip, PageHero } from "@/components/connected-business/page-ui"
import { listAdPackageOffers } from "@/lib/connected-business/ads-packages"
import { verifiedHostnameForBusiness } from "@/lib/connected-business/anchor"
import { campaignsForProject } from "@/lib/connected-business/campaigns"
import { growthPackageOverview } from "@/lib/connected-business/growth-packages"
import { businessPageContext } from "@/lib/connected-business/page-context"
import { businessBase } from "@/lib/connected-business/surface"

export const dynamic = "force-dynamic"

/**
 * Campaigns for a connected business.
 *
 * Two campaign types: a plan the founder runs, and the SEO & Visibility
 * package, which is bought first. The package price and inclusions are admin
 * data — this page only renders what `/growth-packages` returns.
 */
export default async function BusinessCampaignsPage({
  params,
}: {
  params: Promise<{ businessId: string }>
}) {
  const { businessId } = await params
  const { user, business, project, actor } = await businessPageContext(businessId, "growth.read")

  if (!project) return <NotConnected businessId={business.id} what="campaigns" />

  const [campaigns, packages, verifiedHost, adPackages] = await Promise.all([
    campaignsForProject(project.id),
    growthPackageOverview({ businessId: business.id, actor }),
    verifiedHostnameForBusiness(business.id),
    listAdPackageOffers({ businessId: business.id, actor }).catch(() => []),
  ])

  const siteUrl = verifiedHost ? `https://${verifiedHost}` : null

  return (
    <div className="flex flex-col gap-6">
      <PageHero
        eyebrow="Growth"
        title="Campaigns"
        description="Plan a campaign, launch it, and share the tracked link. Atai records what arrives — it never posts, sends or spends for you."
        meta={
          <>
            <Chip tone="muted">
              <Megaphone className="size-3" aria-hidden />
              {campaigns.length === 1 ? "1 campaign" : `${campaigns.length} campaigns`}
            </Chip>
            {packages.postCreditsRemaining > 0 ? (
              <Chip tone="success">{packages.postCreditsRemaining} post credits left</Chip>
            ) : null}
          </>
        }
      />

      <CampaignWorkbench
        businessId={business.id}
        siteUrl={siteUrl}
        initialCampaigns={campaigns}
        packages={packages}
      />

      <AdPackages
        businessId={business.id}
        businessName={business.name}
        packages={adPackages}
        siteUrl={siteUrl}
        canBuy={project.userId === user.id}
      />

      <Link
        href={businessBase(business.id).href("growth")}
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <Compass className="size-3.5" aria-hidden />
        Back to growth
      </Link>
    </div>
  )
}
