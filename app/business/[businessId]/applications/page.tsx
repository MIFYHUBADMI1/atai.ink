import Link from "next/link"
import { notFound } from "next/navigation"
import { BadgeCheck, Globe, ShieldQuestion } from "lucide-react"

import { BusinessWorkspace } from "@/components/connected-business/business-workspace"
import { Chip, PageHero } from "@/components/connected-business/page-ui"
import { buttonVariants } from "@/components/ui/button"
import { verifiedHostnameForBusiness } from "@/lib/connected-business/anchor"
import { businessPageContext } from "@/lib/connected-business/page-context"
import { businessSections } from "@/lib/connected-business/sections"
import { isSharedHostingHost, registrableDomainOf } from "@/lib/domain/host"
import { AppError } from "@/lib/errors"
import { readHostnameOf } from "@/lib/existing-business/view"

export const dynamic = "force-dynamic"

/**
 * Subdomains this business runs. The address is the unit: one proved apex
 * allows sibling subdomains to be registered, and each address carries its own
 * verification badge because a claim proves one host, not its neighbours.
 */
export default async function BusinessApplicationsPage({
  params,
}: {
  params: Promise<{ businessId: string }>
}) {
  const { businessId } = await params
  const { actor, business, project } = await businessPageContext(businessId, "apps.read")
  let sections
  try {
    sections = await businessSections({ businessId: business.id, actor })
  } catch (error) {
    if (error instanceof AppError && (error.code === "NOT_FOUND" || error.code === "BUSINESS_NOT_FOUND")) {
      notFound()
    }
    throw error
  }

  const verifiedHost = await verifiedHostnameForBusiness(business.id)
  const sharedHost = verifiedHost ? isSharedHostingHost(verifiedHost) : false
  const parentDomain = verifiedHost && !sharedHost ? registrableDomainOf(verifiedHost) : null
  const displayHost = verifiedHost ?? (project ? readHostnameOf(project) : undefined)

  return (
    <div className="flex flex-col gap-6">
      <PageHero
        eyebrow="Applications"
        title="Subdomains & branches"
        description="Add the subdomains this business runs — shop, blog, app — and Atai tracks each one. Every address must stay on this business's own domain."
        meta={
          <>
            {displayHost ? (
              <Chip tone="primary">
                <Globe className="size-3 shrink-0" /> <span className="break-all">{displayHost}</span>
              </Chip>
            ) : null}
            {verifiedHost ? (
              <Chip tone="success">
                <BadgeCheck className="size-3" /> Domain proved
              </Chip>
            ) : (
              <Chip tone="warning">
                <ShieldQuestion className="size-3" /> Domain not proved
              </Chip>
            )}
          </>
        }
        actions={
          !verifiedHost ? (
            <Link href={`/business/${business.id}/connection`} className={buttonVariants({ size: "sm" })}>
              Prove your domain
            </Link>
          ) : null
        }
      />
      <BusinessWorkspace
        business={business}
        applications={sections.applications}
        archivedApplications={sections.archivedApplications}
        members={sections.members}
        initialTab="Applications"
        showTabBar={false}
        showHeader={false}
        verifiedHost={verifiedHost}
        parentDomain={parentDomain}
        sharedHost={sharedHost}
      />
    </div>
  )
}
