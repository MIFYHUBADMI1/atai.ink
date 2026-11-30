import { notFound } from "next/navigation"

import { AppError } from "@/lib/errors"

import { PageHero } from "@/components/connected-business/page-ui"
import { AnalyticsKeyCard } from "@/components/connected-business/analytics-key-card"
import { SdkSetupCard } from "@/components/connected-business/sdk-setup-card"
import { BusinessWorkspace } from "@/components/connected-business/business-workspace"
import { businessPageContext } from "@/lib/connected-business/page-context"
import { businessSections } from "@/lib/connected-business/sections"

export const dynamic = "force-dynamic"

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

  return (
    <div className="flex flex-col gap-6">
      <PageHero
        eyebrow="Settings"
        title="Who works on this business"
        description="Members and their roles, and the one place a business is archived. Ownership cannot be handed over from here."
      />
      <BusinessWorkspace
        business={business}
        applications={sections.applications}
        archivedApplications={sections.archivedApplications}
        members={sections.members}
        initialTab="Settings"
        showTabBar={false}
        showHeader={false}
      />
      <AnalyticsKeyCard businessId={business.id} />
      <SdkSetupCard businessId={business.id} />
    </div>
  )
}
