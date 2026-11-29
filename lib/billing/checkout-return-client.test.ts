import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  postJson: vi.fn(),
  restorePendingStart: vi.fn(),
}))

vi.mock("@/lib/client/api", () => ({ postJson: mocks.postJson }))
vi.mock("@/lib/auth/client-intent", () => ({ restorePendingStart: mocks.restorePendingStart }))

import { applyCheckoutReturn } from "./checkout-return-client"

beforeEach(() => {
  vi.resetAllMocks()
  mocks.postJson.mockResolvedValue({ recorded: true, planId: "growth" })
  mocks.restorePendingStart.mockResolvedValue({ prompt: "Build it", href: "/start" })
})

describe("applyCheckoutReturn", () => {
  it("returns the plan the subscription sync actually activated", async () => {
    const result = await applyCheckoutReturn(new URLSearchParams("subscription_id=sub_123&status=active"))

    expect(mocks.postJson).toHaveBeenCalledWith("/api/billing/sync", { subscriptionId: "sub_123" })
    expect(result).toEqual({ next: "start", planId: "growth" })
  })

  it("does not claim a plan when the sync could not record it", async () => {
    mocks.postJson.mockResolvedValue({ recorded: false, reason: "not_found" })

    expect(await applyCheckoutReturn(new URLSearchParams("subscription_id=sub_123"))).toEqual({
      next: "start",
      planId: null,
    })
  })

  it("sends the founder to billing when no pending project is waiting", async () => {
    mocks.restorePendingStart.mockResolvedValue(null)

    expect(await applyCheckoutReturn(new URLSearchParams("subscription_id=sub_123"))).toEqual({
      next: "billing",
      planId: "growth",
    })
  })

  it("ignores a cancel return and never calls the sync route", async () => {
    expect(await applyCheckoutReturn(new URLSearchParams("subscription_id=sub_123&status=cancelled"))).toEqual({
      next: "none",
      planId: null,
    })
    expect(mocks.postJson).not.toHaveBeenCalled()
  })
})
