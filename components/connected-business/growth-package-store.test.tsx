import { describe, expect, it, vi } from "vitest"
import { renderToStaticMarkup } from "react-dom/server"

import { GrowthPackageStore } from "./growth-package-store"
import type { GrowthPackageOverviewView } from "@/lib/types/growth-packages"

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }))
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

/**
 * The package card is the whole sales pitch, so it has to say what the buyer
 * gets, what it costs, and where the work happens — the Blog Studio.
 */

const offer = {
  id: "pkg_seo",
  kind: "seo_visibility" as const,
  kindLabel: "SEO, visibility & rank",
  name: "SEO & Visibility Package",
  description: "Five posts you write and submit, plus one article from the Atai team.",
  creditsPrice: 12_000,
  blogPostCredits: 5,
  seoOptimisations: 2,
  visibilityLiftPercent: 40,
  expertPostIncluded: true,
  expertPostSlaDays: 2,
  active: true,
}

const overview = (overrides: Partial<GrowthPackageOverviewView> = {}): GrowthPackageOverviewView => ({
  packages: [offer],
  purchases: [],
  postCreditsTotal: 0,
  postCreditsUsed: 0,
  postCreditsRemaining: 0,
  studioAccess: false,
  expertPostPending: false,
  ...overrides,
})

const render = (data: GrowthPackageOverviewView) =>
  renderToStaticMarkup(<GrowthPackageStore businessId="biz_1" initial={data} />)

describe("GrowthPackageStore", () => {
  it("states every inclusion the package promises", () => {
    const html = render(overview())

    expect(html).toContain("SEO &amp; Visibility Package")
    expect(html).toContain("Up to 5 blog posts")
    expect(html).toContain("2 search-engine optimisation passes")
    expect(html).toContain("up to 40%")
    expect(html).toContain("within 2 business days")
    expect(html).toContain("reviewed by an Atai editor")
    expect(html).toContain("subscribed to the Atai blog newsletter")
  })

  it("sells the package at the price the catalogue set", () => {
    const html = render(overview())

    expect(html).toContain("12,000 credits")
    expect(html).toContain("Buy for 12,000 credits")
  })

  it("shows an owned package as credits left, not as something to buy again", () => {
    const html = render(
      overview({
        purchases: [
          {
            id: "gpp_1",
            packageId: "pkg_seo",
            kind: "seo_visibility",
            packageName: offer.name,
            creditsPrice: 12_000,
            blogPostCredits: 5,
            seoOptimisations: 2,
            visibilityLiftPercent: 40,
            blogPostCreditsUsed: 1,
            blogPostCreditsRemaining: 4,
            expertPostIncluded: true,
            expertPostState: "in_progress",
            expertPostDueAt: Date.UTC(2026, 0, 9),
            expertPostDeliveredAt: null,
            status: "paid",
            chargedAt: Date.UTC(2026, 0, 7),
            refundedAt: null,
          },
        ],
      }),
    )

    expect(html).toContain("Owned")
    expect(html).toContain("4 of 5 post credits left")
    expect(html).toContain("writing your article")
    expect(html).toContain('href="/business/biz_1/growth/studio/blog"')
    expect(html).toContain("Write your first post")
    expect(html).not.toContain("Buy for")
  })

  it("opens the studio rather than a purchase once every post is submitted", () => {
    const html = render(
      overview({
        purchases: [
          {
            id: "gpp_1",
            packageId: "pkg_seo",
            kind: "seo_visibility",
            packageName: offer.name,
            creditsPrice: 12_000,
            blogPostCredits: 5,
            seoOptimisations: 2,
            visibilityLiftPercent: 40,
            blogPostCreditsUsed: 5,
            blogPostCreditsRemaining: 0,
            expertPostIncluded: true,
            expertPostState: "delivered",
            expertPostDueAt: null,
            expertPostDeliveredAt: Date.UTC(2026, 0, 9),
            status: "paid",
            chargedAt: Date.UTC(2026, 0, 7),
            refundedAt: null,
          },
        ],
      }),
    )

    expect(html).toContain("Open the Blog Studio")
    expect(html).toContain("every post on this package has been submitted")
    expect(html).toContain("has been delivered")
  })

  it("says so when no package is on sale, instead of rendering an empty grid", () => {
    const html = render(overview({ packages: [] }))

    expect(html).toContain("No package is on sale right now")
    expect(html).toContain("Advertising packages are still available below")
  })
})
