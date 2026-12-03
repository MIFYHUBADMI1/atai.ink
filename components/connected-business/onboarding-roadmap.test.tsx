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
  it("shows growth as step four, and opens the package store while it is locked", () => {
    const html = render({ analyticsReady: true, seoReady: true }, noGrowth)

    expect(html).toContain("Grow your visibility and customers")
    expect(html).toContain("Choose a growth package")
    expect(html).toContain("Current step")
  })

  it("opens Growth once a growth package has been bought", () => {
    const html = render(
      { analyticsReady: true, seoReady: true, growthPackageReady: true },
      noGrowth,
    )

    expect(html).toContain("Open Growth")
    expect(html).not.toContain("Choose a growth package")
  })

  it("offers Growth once a post has been submitted", () => {
    const html = render({ analyticsReady: true, seoReady: true, firstPostReady: true })

    expect(html).toContain("Open Growth")
    expect(html).toContain("Completed")
  })

  it("keeps the growth step upcoming until the audit is finished, but leaves the shortcut open", () => {
    const html = render({ analyticsReady: true }, noGrowth)

    expect(html).toContain("Grow your visibility and customers")
    expect(html).toContain("Upcoming")
    // Same as steps 2 and 3: the working surface opens early, the step itself
    // still waits for the one before it.
    expect(html).toContain("Choose a growth package")
  })

  it("keeps the steps after the growth step as coming-soon placeholders", () => {
    const html = render({ analyticsReady: true, seoReady: true }, noGrowth)

    expect(html).toContain("Review your co-founder&#x27;s plan")
    expect(html).toContain("Coming soon")
  })
})
