import Link from "next/link"
import { notFound } from "next/navigation"
import { BadgeCheck, Globe, ShieldQuestion } from "lucide-react"

import { BusinessWorkspace } from "@/components/connected-business/business-workspace"
import { Chip } from "@/components/connected-business/page-ui"
import { buttonVariants } from "@/components/ui/button"
import { requireBusinessAccess } from "@/lib/business/access"
import { ensurePrimaryApplication, verifiedHostnameForBusiness } from "@/lib/connected-business/anchor"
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
  const canManageApplications = await requireBusinessAccess({
    businessId: business.id,
    actor,
    permission: "apps.manage",
  })
    .then(() => true)
    .catch(() => false)

  // A business connected before the primary application existed (or one that
  // came through a migration) still owns its site. Backfill that one row so the
  // page shows the real application instead of an empty subdomain manager.
  if (canManageApplications) {
    await ensurePrimaryApplication({ businessId: business.id, actor, project, name: business.name })
  }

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
  const applicationCount = sections.applications.length

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">Applications</h1>
            {displayHost ? (
              <span className="inline-flex min-w-0 max-w-full items-center gap-1.5 rounded-full border border-border/70 bg-muted/40 px-2.5 py-0.5 text-[11px] text-muted-foreground">
                <Globe className="size-3 shrink-0" aria-hidden />
                <span className="truncate">{displayHost}</span>
                <span aria-hidden>·</span>
                <span className="whitespace-nowrap">
                  {`${applicationCount} subdomain${applicationCount === 1 ? "" : "s"}`}
                </span>
              </span>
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
          </div>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-muted-foreground">
            {canManageApplications
              ? "Add the subdomains this business runs — shop, blog, app — and Atai tracks each one. Every address must stay on this business's own domain."
              : "The subdomains this business runs, with the address Atai tracks for each one. Only the owner can add, archive or restore an application."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={`/business/${business.id}/connection`}
            className={buttonVariants({ variant: verifiedHost ? "outline" : "default", size: "sm" })}
          >
            {canManageApplications
              ? verifiedHost
                ? "Manage addresses"
                : "Prove your domain"
              : "View connection"}
          </Link>
        </div>
      </header>
      <BusinessWorkspace
        business={business}
        applications={sections.applications}
        archivedApplications={sections.archivedApplications}
        members={sections.members}
        initialTab="Applications"
        showTabBar={false}
        showHeader={false}
        canManageApplications={canManageApplications}
        canManageMembers={false}
        canRemoveMembers={false}
        verifiedHost={verifiedHost}
        parentDomain={parentDomain}
        sharedHost={sharedHost}
      />
    </div>
  )
}
