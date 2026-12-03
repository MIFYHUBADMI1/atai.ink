import { describe, expect, it, vi } from "vitest"
import { renderToStaticMarkup } from "react-dom/server"

import { OnboardingRoadmapView } from "./onboarding-roadmap"
import { buildOnboardingRoadmap } from "@/lib/connected-business/onboarding-roadmap"
import type { GrowthPackageOverviewView } from "@/lib/types/growth-packages"

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }))

const noGrowth: GrowthPackageOverviewView = {
  packages: [],
  purchases: [],
  promotions: [],
  postCreditsTotal: 0,
  postCreditsUsed: 0,
  postCreditsRemaining: 0,
  studioAccess: false,
  expertPostPending: false,
}

const render = (
  input: Parameters<typeof buildOnboardingRoadmap>[0],
  growth: GrowthPackageOverviewView | null = null,
) =>
  renderToStaticMarkup(
    <OnboardingRoadmapView
      businessId="biz_1"
      roadmap={buildOnboardingRoadmap(input)}
      apiBaseUrl="https://atai.ink"
      canUnmarkAnalytics={false}
      growth={growth}
    />,
  )

describe("onboarding roadmap view", () => {
  it("shows growth as step four, and opens the options selector while it is locked", () => {
    const html = render({ analyticsReady: true, seoReady: true }, noGrowth)

    expect(html).toContain("Grow your visibility and customers")
    expect(html).toContain("Choose how to grow")
    expect(html).toContain("Current step")
  })

  it("keeps the growth options reachable once a growth package has been bought", () => {
    const html = render(
      { analyticsReady: true, seoReady: true, growthPackageReady: true },
      noGrowth,
    )

    expect(html).toContain("See growth options")
    expect(html).not.toContain("Open Growth")
    expect(html).not.toContain("Choose how to grow")
  })

  it("shows the countdown and the repurchase lock while a promotion is running", () => {
    const now = Date.now()
    const growth: GrowthPackageOverviewView = {
      ...noGrowth,
      promotions: [
        {
          id: "gpp_1",
          source: "growth_package",
          packageId: "pkg_seo",
          packageName: "SEO & Visibility",
          purchasedAt: now - 20 * 24 * 60 * 60 * 1000,
          durationDays: 30,
          endsAt: now + 10 * 24 * 60 * 60 * 1000,
          active: true,
          daysLeft: 10,
        },
      ],
    }

    const html = render(
      { analyticsReady: true, seoReady: true, growthPackageReady: true },
      growth,
    )

    expect(html).toContain("Running ·")
    expect(html).toContain("promotion is live")
    expect(html).toContain("You can buy it again when it ends.")
    expect(html).toContain("View your promotion")
  })

  it("offers growth options once a post has been submitted", () => {
    const html = render({ analyticsReady: true, seoReady: true, firstPostReady: true })

    expect(html).toContain("See growth options")
    expect(html).toContain("Completed")
  })

  it("keeps the growth step upcoming until the audit is finished, but leaves the shortcut open", () => {
    const html = render({ analyticsReady: true }, noGrowth)

    expect(html).toContain("Grow your visibility and customers")
    expect(html).toContain("Upcoming")
    // Same as steps 2 and 3: the working surface opens early, the step itself
    // still waits for the one before it.
    expect(html).toContain("Choose how to grow")
  })

  it("keeps the steps after the growth step as coming-soon placeholders", () => {
    const html = render({ analyticsReady: true, seoReady: true }, noGrowth)

    expect(html).toContain("Review your co-founder&#x27;s plan")
    expect(html).toContain("Coming soon")
  })
})
