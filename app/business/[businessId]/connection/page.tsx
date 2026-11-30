import { redirect } from "next/navigation"
import { BadgeCheck, Globe, PlugZap, ShieldQuestion } from "lucide-react"

import { Chip, PageHero } from "@/components/connected-business/page-ui"
import { BusinessProfile } from "@/components/existing-business/business-profile"
import { businessPageContext } from "@/lib/connected-business/page-context"
import { businessBaseRef } from "@/lib/connected-business/surface"
import { listProjectDomains } from "@/lib/domain/service"
import { buildIntakeView } from "@/lib/existing-business/view"

export const dynamic = "force-dynamic"

/**
 * The completed setup lives here once the overview stops showing the stepper.
 *
 * It is the same `BusinessProfile` the overview used during onboarding, so the
 * key, handshake snippet, disconnect control and step history keep one
 * implementation. The overview only links to it after the connection is
 * verified.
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

  return (
    <div className="flex flex-col gap-6">
      <PageHero
        eyebrow="Connected business"
        title="Connection"
        description="The key, the handshake and the live signal that keeps your co-founder working from what actually happens in your business."
        meta={
          <>
            {view.website.url ? (
              <Chip tone="primary">
                <Globe className="size-3" aria-hidden />
                <span className="break-all">{view.website.url.replace(/^https?:\/\//, "")}</span>
              </Chip>
            ) : null}
            {view.domain.verified ? (
              <Chip tone="success">
                <BadgeCheck className="size-3" aria-hidden />
                Domain proved
              </Chip>
            ) : (
              <Chip tone="warning">
                <ShieldQuestion className="size-3" aria-hidden />
                Domain not proved
              </Chip>
            )}
            {view.connection.status === "verified" ? (
              <Chip tone="success">
                <PlugZap className="size-3" aria-hidden />
                Connected
              </Chip>
            ) : null}
          </>
        }
      />

      <BusinessProfile
        projectId={anchor.projectId}
        initialView={view}
        base={businessBaseRef(business.id)}
        apiBase={`/api/businesses/${business.id}`}
        costUrl={`/api/billing/business-connect?businessId=${business.id}`}
        engineSettingsNext={`/business/${business.id}/connection`}
        headingLevel="h2"
      />
    </div>
  )
}
