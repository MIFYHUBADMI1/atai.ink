import { describe, expect, it } from "vitest"
import { renderToStaticMarkup } from "react-dom/server"

import { CampaignTypes } from "./campaign-types"
import type { GrowthPackageOverviewView } from "@/lib/types/growth-packages"

function overview(overrides: Partial<GrowthPackageOverviewView> = {}): GrowthPackageOverviewView {
  return {
    packages: [
      {
        id: "gpk_1",
        kind: "seo_visibility",
        kindLabel: "SEO, visibility & rank",
        name: "SEO & Visibility Package",
        description: "Five posts plus one expert article.",
        creditsPrice: 12_000,
        blogPostCredits: 5,
        expertPostIncluded: true,
        expertPostSlaDays: 2,
        active: true,
      },
    ],
    purchases: [],
    postCreditsTotal: 0,
    postCreditsUsed: 0,
    postCreditsRemaining: 0,
    studioAccess: false,
    expertPostPending: false,
    ...overrides,
  }
}

function owned(): GrowthPackageOverviewView["purchases"] {
  return [
    {
      id: "gpp_1",
      packageId: "gpk_1",
      kind: "seo_visibility",
      packageName: "SEO & Visibility Package",
      creditsPrice: 12_000,
      blogPostCredits: 5,
      blogPostCreditsUsed: 2,
      blogPostCreditsRemaining: 3,
      expertPostIncluded: true,
      expertPostState: "queued",
      expertPostDueAt: Date.UTC(2026, 0, 9),
      expertPostDeliveredAt: null,
      status: "paid",
      chargedAt: Date.UTC(2026, 0, 7),
      refundedAt: null,
    },
  ]
}

function render(data: GrowthPackageOverviewView) {
  return renderToStaticMarkup(
    <CampaignTypes businessId="biz_1" initial={data} onPlan={() => undefined} />,
  )
}

describe("CampaignTypes", () => {
  it("shows the admin price, never a number of its own", () => {
    const html = render(overview())
    expect(html).toContain("12,000 credits")
    expect(html).toContain("Buy for 12,000 credits")
  })

  it("shows the same package at a different admin price", () => {
    const data = overview()
    data.packages = [{ ...data.packages[0], creditsPrice: 7_500 }]
    const html = render(data)
    expect(html).toContain("Buy for 7,500 credits")
    expect(html).not.toContain("12,000")
  })

  it("offers the free plan beside the package", () => {
    const html = render(overview())
    expect(html).toContain("Plan it yourself")
    expect(html).toContain("Plan a campaign")
  })

  it("replaces the buy button with the remaining post credits once owned", () => {
    const html = render(overview({ purchases: owned(), postCreditsRemaining: 3, studioAccess: true }))
    expect(html).not.toContain("Buy for")
    expect(html).toContain("3 of 5 post credits left")
    expect(html).toContain("Plan the SEO campaign")
  })

  it("explains an unavailable package instead of showing a price", () => {
    const html = render(overview({ packages: [] }))
    expect(html).toContain("Not available")
    expect(html).not.toContain("Buy for")
  })
})
