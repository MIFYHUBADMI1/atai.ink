import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  subscriptionFindOne: vi.fn(),
  projectFindOne: vi.fn(),
  catalog: vi.fn(),
}))

vi.mock("server-only", () => ({}))
vi.mock("@/lib/db/collections", () => ({
  subscriptionRecordsCol: async () => ({ findOne: mocks.subscriptionFindOne }),
  projectsCol: async () => ({ findOne: mocks.projectFindOne }),
}))
vi.mock("@/lib/billing/catalog/customer-catalog", () => ({
  getCustomerCatalogSnapshot: mocks.catalog,
}))

import { hasChosenOnboardingPlan, userNeedsOnboardingPlan } from "./access"

function user(overrides: Record<string, unknown> = {}) {
  return { id: "u1", isAdmin: false, onboarding: {}, ...overrides } as never
}

beforeEach(() => {
  vi.resetAllMocks()
  mocks.subscriptionFindOne.mockResolvedValue(null)
  mocks.projectFindOne.mockResolvedValue(null)
  mocks.catalog.mockResolvedValue({
    plans: [
      { id: "free_plan", priceUSD: 0, active: true },
      { id: "paid_plan", priceUSD: 49, active: true },
    ],
  })
})

describe("hasChosenOnboardingPlan", () => {
  it("accepts a confirmed free catalog plan", () => {
    expect(hasChosenOnboardingPlan(user({ onboarding: { planConfirmedAt: 1 } }))).toBe(true)
  })

  it("does not accept a bare plan selection", () => {
    expect(hasChosenOnboardingPlan(user({ onboarding: { selectedPlanId: "free_plan" } }))).toBe(false)
    expect(hasChosenOnboardingPlan(user({ onboarding: { selectedPlanId: "paid_plan" } }))).toBe(false)
  })

  it("accepts a completed legacy mission", () => {
    expect(hasChosenOnboardingPlan(user({ onboarding: { completedAt: 1 } }))).toBe(true)
  })

  it("exempts admins", () => {
    expect(hasChosenOnboardingPlan(user({ isAdmin: true }))).toBe(true)
  })

  it("does not accept an account with no plan or completed mission", () => {
    expect(hasChosenOnboardingPlan(user())).toBe(false)
  })
})

describe("userNeedsOnboardingPlan", () => {
  it("locks an account with no plan, subscription or project", async () => {
    await expect(userNeedsOnboardingPlan(user())).resolves.toBe(true)
  })

  it("accepts any free plan the published catalog defines", async () => {
    await expect(
      userNeedsOnboardingPlan(user({ onboarding: { selectedPlanId: "free_plan" } })),
    ).resolves.toBe(false)
  })

  it("does not accept a paid plan before checkout", async () => {
    await expect(
      userNeedsOnboardingPlan(user({ onboarding: { selectedPlanId: "paid_plan" } })),
    ).resolves.toBe(true)
  })

  it("does not accept an id the catalog does not define", async () => {
    await expect(
      userNeedsOnboardingPlan(user({ onboarding: { selectedPlanId: "not_a_plan" } })),
    ).resolves.toBe(true)
  })

  it("exempts a live subscription and a legacy project without reading the catalog", async () => {
    mocks.subscriptionFindOne.mockResolvedValue({ _id: "sub" })
    await expect(userNeedsOnboardingPlan(user())).resolves.toBe(false)

    vi.resetAllMocks()
    mocks.projectFindOne.mockResolvedValue({ _id: "proj" })
    await expect(userNeedsOnboardingPlan(user())).resolves.toBe(false)
    expect(mocks.catalog).not.toHaveBeenCalled()
  })
})
