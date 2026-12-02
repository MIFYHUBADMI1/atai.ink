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
    />,
  )

describe("onboarding roadmap view", () => {
  it("shows the first blog post as step four, with its own action", () => {
    const html = render({ analyticsReady: true, seoReady: true })

    expect(html).toContain("Publish your first blog post")
    expect(html).toContain("Open the Blog Studio")
    expect(html).toContain("Current step")
  })

  it("offers a review once a post has been submitted", () => {
    const html = render({ analyticsReady: true, seoReady: true, firstPostReady: true })

    expect(html).toContain("Review your posts")
    expect(html).toContain("Completed")
  })

  it("keeps the first post upcoming until the audit is finished, but leaves the shortcut open", () => {
    const html = render({ analyticsReady: true })

    expect(html).toContain("Publish your first blog post")
    expect(html).toContain("Upcoming")
    // Same as steps 2 and 3: the working surface opens early, the step itself
    // still waits for the one before it.
    expect(html).toContain("Open the Blog Studio")
  })

  it("keeps the steps after the first post as coming-soon placeholders", () => {
    const html = render({ analyticsReady: true, seoReady: true })

    expect(html).toContain("Review your co-founder&#x27;s plan")
    expect(html).toContain("Coming soon")
  })
})
