import { Share2 } from "lucide-react"

import { NotConnected } from "@/components/connected-business/not-connected"
import { EmptyPanel, PageHero } from "@/components/connected-business/page-ui"
import { SocialWorkspace } from "@/components/social/social-workspace"
import { businessPageContext } from "@/lib/connected-business/page-context"
import { resolveBusinessSocialScope } from "@/lib/connected-business/social-scope"
import { isBundleSocialConfigured } from "@/lib/social/config"
import { isSocialPublishingEnabledForUser } from "@/lib/connected-business/social/flags"
import { socialWorkspaceSnapshot } from "@/lib/social/service"

export const dynamic = "force-dynamic"

export default async function BusinessSocialPage({
  params,
  searchParams,
}: {
  params: Promise<{ businessId: string }>
  searchParams: Promise<{ social?: string }>
}) {
  const { businessId } = await params
  const { social } = await searchParams
  const { business, anchor, actor } = await businessPageContext(businessId, "growth.read")

  if (!anchor) return <NotConnected businessId={business.id} what="Social publishing" />

  const scope = await resolveBusinessSocialScope({ businessId: business.id, actor, permission: "growth.read" })
  const configured = isBundleSocialConfigured()
  const enabled = isSocialPublishingEnabledForUser(scope.planOwnerId)

  if (!configured) {
    return (
      <div className="flex flex-col gap-6">
        <PageHero
          eyebrow="Grow"
          title="Social publishing"
          description="Write once, confirm the accounts and time, and let Atai hand the post to bundle.social. Atai never stores a social password or OAuth token."
        />
        <EmptyPanel
          icon={Share2}
          title="Social publishing is not configured yet"
          description="The bundle.social API key is missing on this deployment. Nothing is broken for the rest of the business — ask support to finish the integration."
        />
      </div>
    )
  }

  if (!enabled) {
    return (
      <div className="flex flex-col gap-6">
        <PageHero
          eyebrow="Grow"
          title="Social publishing"
          description="Write once, confirm the accounts and time, and let Atai hand the post to bundle.social."
        />
        <EmptyPanel
          icon={Share2}
          title="Social publishing is not open for this account yet"
          description="This surface is being rolled out in stages. Your existing business data is untouched; ask support to add this account to the rollout."
        />
      </div>
    )
  }

  if (social === "connected") {
    try {
      const { syncSocialAccounts } = await import("@/lib/social/service")
      await syncSocialAccounts(scope)
    } catch {
      // The workspace still renders the accounts we already stored.
    }
  }

  const snapshot = await socialWorkspaceSnapshot(scope)
  return (
    <div className="flex flex-col gap-6">
      <PageHero
        eyebrow="Grow"
        title="Social publishing"
        description="Write once, confirm the accounts and time, and let Atai hand the post to bundle.social. Nothing is scheduled or published until you confirm it."
      />
      <SocialWorkspace
        apiBase={`/api/businesses/${business.id}/social`}
        surface="business"
        projectName={business.name}
        initialSnapshot={snapshot}
      />
    </div>
  )
}
