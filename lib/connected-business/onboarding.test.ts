import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  requireBusinessAccess: vi.fn(),
  findOneAndUpdate: vi.fn(),
}))

vi.mock("@/lib/business/access", () => ({ requireBusinessAccess: mocks.requireBusinessAccess }))
vi.mock("@/lib/db/collections", () => ({
  businessesCol: async () => ({ findOneAndUpdate: mocks.findOneAndUpdate }),
}))

import { markOnboardingStepComplete, onboardingCompletedStepIds, unmarkOnboardingStepComplete } from "./onboarding"

const actor = { kind: "user" as const, id: "user_1" }

describe("onboarding progress writes", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.requireBusinessAccess.mockResolvedValue({ business: { id: "biz_1" } })
    mocks.findOneAndUpdate.mockResolvedValue({ id: "biz_1" })
  })

  it("stores a manual completion on the exact step path", async () => {
    await markOnboardingStepComplete({ businessId: "biz_1", actor, stepId: "analytics", now: 123 })

    expect(mocks.findOneAndUpdate).toHaveBeenCalledWith(
      { id: "biz_1" },
      {
        $set: {
          "onboarding.steps.analytics": { completedAt: 123, completedBy: "user_1", source: "manual" },
          "onboarding.updatedAt": 123,
        },
      },
      { returnDocument: "after" },
    )
  })

  it("refuses an unknown step before touching the database", async () => {
    await expect(
      markOnboardingStepComplete({ businessId: "biz_1", actor, stepId: "not-a-step" }),
    ).rejects.toMatchObject({ code: "VALIDATION", status: 422 })
    expect(mocks.findOneAndUpdate).not.toHaveBeenCalled()
  })

  it("clears a manual mark without touching the business timestamp", async () => {
    await unmarkOnboardingStepComplete({ businessId: "biz_1", actor, stepId: "analytics", now: 456 })

    expect(mocks.findOneAndUpdate).toHaveBeenCalledWith(
      { id: "biz_1" },
      {
        $unset: { "onboarding.steps.analytics": "" },
        $set: { "onboarding.updatedAt": 456 },
      },
      { returnDocument: "after" },
    )
  })

  it("is a 404 when the business no longer exists", async () => {
    mocks.findOneAndUpdate.mockResolvedValue(null)

    await expect(
      markOnboardingStepComplete({ businessId: "biz_1", actor, stepId: "analytics" }),
    ).rejects.toMatchObject({ code: "NOT_FOUND", status: 404 })
  })

  it("reads the stored step ids", () => {
    expect(
      onboardingCompletedStepIds({
        onboarding: { steps: { analytics: { completedAt: 1, source: "manual" } } },
      }),
    ).toEqual(["analytics"])
    expect(onboardingCompletedStepIds({})).toEqual([])
  })
})
