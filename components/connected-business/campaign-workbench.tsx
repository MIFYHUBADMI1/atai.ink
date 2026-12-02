"use client"

import { useRef, useState } from "react"

import { CampaignTypes } from "@/components/connected-business/campaign-types"
import { LaunchCampaignBody } from "@/components/connected-business/launch-campaign-dialog"
import type { CampaignView } from "@/lib/connected-business/campaign-view"
import type { CampaignKind } from "@/lib/types/db"
import type { GrowthPackageOverviewView } from "@/lib/types/growth-packages"

/**
 * The campaigns page body: the type picker, then the planner.
 *
 * The type only decides what the planner offers and which `kind` the campaign
 * carries; the route is still the one that refuses a package campaign without a
 * purchase, so a browser that lies is told no.
 */
export function CampaignWorkbench({
  businessId,
  siteUrl,
  initialCampaigns,
  packages,
}: {
  businessId: string
  siteUrl: string | null
  initialCampaigns: CampaignView[]
  packages: GrowthPackageOverviewView
}) {
  const [kind, setKind] = useState<CampaignKind>("manual")
  const [formRequests, setFormRequests] = useState(0)
  const planner = useRef<HTMLDivElement | null>(null)

  function plan(next: CampaignKind) {
    setKind(next)
    setFormRequests((count) => count + 1)
    planner.current?.scrollIntoView({ behavior: "smooth", block: "start" })
  }

  return (
    <div className="flex flex-col gap-6">
      <CampaignTypes businessId={businessId} initial={packages} onPlan={plan} />

      <section ref={planner} className="scroll-mt-24 rounded-2xl border border-border bg-card p-4 sm:p-5">
        <div className="mb-3">
          <h2 className="text-sm font-semibold">Your campaigns</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {kind === "seo_package"
              ? "This campaign is planned from your SEO & Visibility package. Atai is owed the work you bought."
              : "A campaign is a plan you run. Atai tracks the link it generates — it never posts or spends."}
          </p>
        </div>
        <LaunchCampaignBody
          businessId={businessId}
          siteUrl={siteUrl}
          initialCampaigns={initialCampaigns}
          open
          initialKind={kind}
          requestForm={formRequests}
          onCompleted={() => undefined}
          onClose={() => undefined}
        />
      </section>
    </div>
  )
}
