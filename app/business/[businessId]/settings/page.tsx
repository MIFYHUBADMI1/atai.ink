import { notFound } from "next/navigation"
import Link from "next/link"
import { BarChart3 } from "lucide-react"

import { AppError } from "@/lib/errors"

import { PageHero, SectionCard } from "@/components/connected-business/page-ui"
import { buttonVariants } from "@/components/ui/button"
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
        title="Make this business yours"
        description="Your logo and name, the people who work here, and the one place a business is archived. Ownership cannot be handed over from here."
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
    </div>
  )
}
