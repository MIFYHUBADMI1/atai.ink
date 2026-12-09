import Link from "next/link"
import { notFound } from "next/navigation"
import { BarChart3, PlugZap } from "lucide-react"

import { BusinessDangerZone } from "@/components/connected-business/business-danger-zone"
import { BusinessLifecycleSettings } from "@/components/connected-business/business-lifecycle-settings"
import { BusinessNotificationSettings } from "@/components/connected-business/business-notification-settings"
import { BusinessProfileSettings } from "@/components/connected-business/business-profile-settings"
import { BusinessTeamSettings } from "@/components/connected-business/business-team-settings"
import { PageHero, SectionCard } from "@/components/connected-business/page-ui"
import { BusinessWorkspace } from "@/components/connected-business/business-workspace"
import { buttonVariants } from "@/components/ui/button"
import { requireBusinessAccess } from "@/lib/business/access"
import { resolveBusinessTeamSettings } from "@/lib/business/team-settings"
import { businessPageContext } from "@/lib/connected-business/page-context"
import { businessSections } from "@/lib/connected-business/sections"
import { authorizeTeamCustomization, entitlementDenial } from "@/lib/billing/entitlements/require"
import { AppError } from "@/lib/errors"
import {
  DEFAULT_BUSINESS_NOTIFICATION_PREFERENCES,
  readBusinessNotificationPreferences,
} from "@/lib/notifications/business-preferences"

export const dynamic = "force-dynamic"

/**
 * One place for the business's identity, people, notifications and the two
 * irreversible actions. Applications moved to their own page; this page is
 * about the business itself.
 */
export default async function BusinessSettingsPage({
  params,
}: {
  params: Promise<{ businessId: string }>
}) {
  const { businessId } = await params
  const { actor, business } = await businessPageContext(businessId, "business.read")
  let sections
  try {
    sections = await businessSections({ businessId: business.id, actor })
  } catch (error) {
    if (error instanceof AppError && (error.code === "NOT_FOUND" || error.code === "BUSINESS_NOT_FOUND")) {
      notFound()
    }
    throw error
  }

  const access = await requireBusinessAccess({
    businessId: business.id,
    actor,
    permission: "business.manage",
    allowArchived: true,
  }).catch(() => null)
  const canManage = Boolean(access)
  const canManageMembers = Boolean(
    await requireBusinessAccess({
      businessId: business.id,
      actor,
      permission: "members.manage",
    }).catch(() => null),
  )
  const canDelete = access?.role === "owner"
  const archived = business.status === "archived"
  const teamDenial = entitlementDenial(await authorizeTeamCustomization(actor.id))
  const preferences =
    (await readBusinessNotificationPreferences(business.id)) ?? DEFAULT_BUSINESS_NOTIFICATION_PREFERENCES

  return (
    <div className="flex flex-col gap-6">
      <PageHero
        eyebrow="Settings"
        title="Make this business yours"
        description="Its name, mark and description; the specialist teams that answer for it; the people who can open it; the emails you receive; and the actions that change or end it. Ownership cannot be handed over from here."
      />

      <BusinessProfileSettings business={business} canManage={canManage} />

      <BusinessTeamSettings
        businessId={business.id}
        initial={resolveBusinessTeamSettings(business.teamSettings)}
        canManage={canManage}
        canCustomize={!teamDenial}
        denialMessage={teamDenial?.message ?? null}
        archived={archived}
      />

      <section className="flex flex-col gap-3">
        <div className="min-w-0">
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-primary">People & access</p>
          <h2 className="mt-1 text-lg font-semibold tracking-tight">Who can open this business</h2>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-muted-foreground">
            Every person listed here can sign in and view this business. Only the owner can add or remove someone.
          </p>
        </div>
        <BusinessWorkspace
          business={business}
          applications={sections.applications}
          archivedApplications={sections.archivedApplications}
          members={sections.members}
          initialTab="People"
          showTabBar={false}
          showHeader={false}
          canManageMembers={canManageMembers}
          canRemoveMembers={canManage}
          canManageApplications={canManage}
        />
      </section>

      <BusinessNotificationSettings
        businessId={business.id}
        initial={preferences}
        canManage={canManage}
        archived={archived}
      />

      <BusinessLifecycleSettings businessId={business.id} archived={archived} canManage={canManage} />

      <div className="grid gap-4 lg:grid-cols-2">
        <SectionCard
          icon={BarChart3}
          title="Analytics & SDK setup"
          description="Set up analytics and the Atai SDK from the Getting started roadmap, where your setup progress is tracked and step 2 walks you through both."
          actions={
            <Link href={`/business/${business.id}/onboarding`} className={buttonVariants({ size: "sm" })}>
              Open getting started
            </Link>
          }
        />
        <SectionCard
          icon={PlugZap}
          title="Connection details"
          description="The key, the handshake and the live signal that keeps your co-founder working from what actually happens in your business."
          actions={
            <Link
              href={`/business/${business.id}/connection`}
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              Open connection
            </Link>
          }
        />
      </div>

      <BusinessDangerZone businessId={business.id} businessName={business.name} canDelete={canDelete} />
    </div>
  )
}
