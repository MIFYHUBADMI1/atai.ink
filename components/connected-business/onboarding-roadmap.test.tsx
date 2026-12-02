import { describe, expect, it, vi } from "vitest"
import { renderToStaticMarkup } from "react-dom/server"

import { OnboardingRoadmapView } from "./onboarding-roadmap"
import { buildOnboardingRoadmap } from "@/lib/connected-business/onboarding-roadmap"

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }))

const render = (input: Parameters<typeof buildOnboardingRoadmap>[0]) =>
  renderToStaticMarkup(
    <OnboardingRoadmapView
      businessId="biz_1"
      roadmap={buildOnboardingRoadmap(input)}
      apiBaseUrl="https://atai.ink"
      canUnmarkAnalytics={false}
      siteUrl="https://bakery.example"
      campaigns={[]}
    />,
  )

describe("onboarding roadmap view", () => {
  it("shows the campaign launch as step four, with its own action", () => {
    const html = render({ analyticsReady: true, seoReady: true })

    expect(html).toContain("Launch your first campaign")
    expect(html).toContain("Plan your launch")
    expect(html).toContain("Current step")
  })

  it("offers a review once a campaign has launched", () => {
    const html = render({ analyticsReady: true, seoReady: true, launchReady: true })

    expect(html).toContain("Review campaigns")
    expect(html).toContain("Completed")
  })

  it("keeps the launch upcoming until the audit is finished, but leaves the shortcut open", () => {
    const html = render({ analyticsReady: true })

    expect(html).toContain("Launch your first campaign")
    expect(html).toContain("Upcoming")
    // Same as steps 2 and 3: the working surface opens early, the step itself
    // still waits for the one before it.
    expect(html).toContain("Plan your launch")
  })

  it("keeps the steps after the launch as coming-soon placeholders", () => {
    const html = render({ analyticsReady: true, seoReady: true })

    expect(html).toContain("Review your co-founder&#x27;s plan")
    expect(html).toContain("Coming soon")
  })
})
