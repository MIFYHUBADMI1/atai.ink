import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  useSession: vi.fn(),
  useProjects: vi.fn(),
  search: new URLSearchParams(),
}))

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/dashboard",
  useSearchParams: () => mocks.search,
}))

vi.mock("@/lib/client/api", () => ({
  useSession: mocks.useSession,
  useProjects: mocks.useProjects,
}))

vi.mock("@/lib/client/onboarding-video", () => ({
  useOnboardingVideoEmbedUrl: () => null,
}))

vi.mock("@/lib/auth/client-intent", () => ({
  peekPendingStart: () => null,
  restorePendingStart: vi.fn(),
  resendVerificationEmail: vi.fn(),
  savePendingStart: vi.fn(),
}))

vi.mock("@/lib/onboarding/activate", () => ({
  saveOnboardingProfile: vi.fn(),
  recordOnboardingDismissed: vi.fn(),
}))

vi.mock("@/lib/billing/checkout-return-client", () => ({
  applyCheckoutReturn: vi.fn(),
}))

vi.mock("@/components/brand-logo", () => ({
  BrandMark: () => createElement("span", null, "Atai"),
}))

vi.mock("@/components/onboarding/theme-picker", () => ({
  OnboardingThemePicker: () => createElement("div", null, "THEME_PICKER"),
}))

vi.mock("@/components/onboarding/path-step", () => ({
  OnboardingPathStep: () => createElement("div", null, "PATH_STEP"),
}))

vi.mock("@/components/onboarding/plan-step", () => ({
  OnboardingPlanStep: () => createElement("div", null, "PLAN_STEP"),
}))

vi.mock("@/components/landing/composer", () => ({
  LandingComposer: () => createElement("div", null, "COMPOSER"),
}))

vi.mock("@/components/video-embed", () => ({
  VideoEmbed: () => createElement("div", null, "VIDEO"),
}))

import { FirstMission } from "./first-mission"

function session(overrides: { onboarding?: Record<string, unknown>; planRequired?: boolean } = {}) {
  return {
    planRequired: overrides.planRequired ?? false,
    user: {
      id: "user_1",
      name: "Ada",
      email: "ada@example.com",
      emailVerified: true,
      onboarding: overrides.onboarding ?? {},
    },
    credits: { available: 1000 },
    refresh: vi.fn(),
  }
}

function setProjects(input: { projects?: unknown[]; hasLoaded?: boolean } = {}) {
  mocks.useProjects.mockReturnValue({
    projects: input.projects ?? [],
    hasLoaded: input.hasLoaded ?? true,
    isLoading: false,
    error: null,
    refresh: vi.fn(),
  })
}

function render() {
  return renderToStaticMarkup(createElement(FirstMission))
}

beforeEach(() => {
  vi.clearAllMocks()
  mocks.search = new URLSearchParams()
  mocks.useSession.mockReturnValue({ session: session(), refresh: vi.fn() })
  setProjects()
})

describe("FirstMission project-load gate", () => {
  it("does not open onboarding until projects have actually loaded", () => {
    setProjects({ hasLoaded: false, projects: [] })

    expect(render()).toBe("")
  })

  it("opens the mission for a loaded account with no projects", () => {
    mocks.useSession.mockReturnValue({ session: session({ planRequired: true }), refresh: vi.fn() })
    const html = render()

    expect(html).toContain("data-onboarding-mission")
    expect(html).toContain("Step 1 of")
    expect(html).toContain("THEME_PICKER")
  })

  it("does not show the mission for an account that already owns a project", () => {
    setProjects({ hasLoaded: true, projects: [{ id: "proj_1" }] })

    expect(render()).toBe("")
  })

  it("does not show the mission after a plan-holder dismissed it", () => {
    mocks.useSession.mockReturnValue({
      session: session({ onboarding: { dismissedAt: 123, selectedPlanId: "free_plan" } }),
      refresh: vi.fn(),
    })

    expect(render()).toBe("")
  })

  it("keeps the mission open after an old dismissal when no plan was chosen", () => {
    mocks.useSession.mockReturnValue({
      session: session({ planRequired: true, onboarding: { dismissedAt: 123 } }),
      refresh: vi.fn(),
    })

    expect(render()).toContain("data-onboarding-mission")
  })

  it("does not offer skip before a plan is chosen", () => {
    mocks.useSession.mockReturnValue({ session: session({ planRequired: true }), refresh: vi.fn() })
    const html = render()

    expect(html).toContain("Choose a plan to continue")
    expect(html).not.toContain("Skip for now")
  })

  it("holds the mission while a checkout return is confirmed", () => {
    mocks.search = new URLSearchParams("mission=1&subscription_id=sub_1")

    const html = render()

    expect(html).toContain("Confirming your plan")
    expect(html).not.toContain("THEME_PICKER")
  })

  it("reopens the mission when the founder explicitly asks for it", () => {
    mocks.search = new URLSearchParams("mission=1")
    mocks.useSession.mockReturnValue({
      session: session({ onboarding: { dismissedAt: 123, selectedPlanId: "free_plan" } }),
      refresh: vi.fn(),
    })

    expect(render()).toContain("data-onboarding-mission")
  })
})
