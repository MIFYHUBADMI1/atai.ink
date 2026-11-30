import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  updateOne: vi.fn(),
}))

vi.mock("@/lib/db/collections", () => ({
  usersCol: async () => ({ updateOne: mocks.updateOne }),
  ensureIndexes: async () => undefined,
}))
vi.mock("@/lib/billing/credit-service", () => ({ grantCredits: vi.fn() }))
vi.mock("@/lib/billing/runtime-config", () => ({ getRewardSettings: vi.fn(async () => ({ welcomeBonus: 0 })) }))

import { setPasswordHash } from "./users"

describe("setPasswordHash", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    mocks.updateOne.mockResolvedValue({ matchedCount: 1 })
  })

  it("only updates the hash that was verified, so a concurrent change cannot be overwritten", async () => {
    const session = { id: "tx" } as never

    await expect(setPasswordHash("u1", "new-hash", session, "old-hash")).resolves.toBe(true)

    expect(mocks.updateOne).toHaveBeenCalledWith(
      { id: "u1", deletedAt: { $exists: false }, passwordHash: "old-hash" },
      { $set: { passwordHash: "new-hash", updatedAt: expect.any(Number) } },
      { session },
    )
  })

  it("reports a lost race instead of claiming the write succeeded", async () => {
    mocks.updateOne.mockResolvedValue({ matchedCount: 0 })

    await expect(setPasswordHash("u1", "new-hash", undefined, "old-hash")).resolves.toBe(false)
  })
})
