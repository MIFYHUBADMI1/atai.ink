import { beforeEach, describe, expect, it, vi } from "vitest"

const h = vi.hoisted(() => {
  type MockUser = { id?: string; referralCode?: string; referralCodeCreatedAt?: number }
  type MockFilter = { id?: string | { $ne?: string }; referralCode?: string }
  const state = { users: [] as MockUser[] }
  const users = {
    findOne: vi.fn(async (filter: MockFilter) => {
      if (filter.referralCode) {
        return (
          state.users.find(
            (user) =>
              user.referralCode === filter.referralCode &&
              (filter.id?.$ne === undefined || user.id !== filter.id.$ne),
          ) ?? null
        )
      }
      return state.users.find((user) => user.id === filter.id) ?? null
    }),
    findOneAndUpdate: vi.fn(async (filter: MockFilter, update: { $set: MockUser }) => {
      const user = state.users.find((candidate) => candidate.id === filter.id)
      if (!user || user.referralCode) return null
      Object.assign(user, update.$set)
      return user
    }),
  }
  return { state, users }
})

vi.mock("@/lib/db/collections", () => ({
  ensureIndexes: async () => {},
  referralsCol: async () => ({}),
  usersCol: async () => h.users,
  buildRunsCol: async () => ({}),
}))
vi.mock("@/lib/db/mongodb", () => ({ getMongoClient: async () => ({ startSession: () => ({}) }) }))
vi.mock("@/lib/billing/credit-service", () => ({ grantCredits: vi.fn() }))
vi.mock("@/lib/billing/runtime-config", () => ({ getRewardSettings: vi.fn() }))
vi.mock("@/lib/logging/logger", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }))
vi.mock("@/lib/email/mailer", () => ({ sendMail: vi.fn() }))
vi.mock("@/lib/email/templates", () => ({ referralWelcomeEmail: vi.fn() }))
vi.mock("@/lib/env", () => ({ isSmtpConfigured: () => false }))

import { createReferralCodeOnce, getReferralCode, ReferralCodeLockedError } from "./referrals"

beforeEach(() => {
  vi.clearAllMocks()
  h.state.users = [{ id: "user_1", email: "founder@example.com" }]
})

describe("one referral code per account", () => {
  it("returns null before the account has created its link", async () => {
    await expect(getReferralCode("user_1")).resolves.toBeNull()
  })

  it("creates one generated code and returns it afterwards", async () => {
    const code = await createReferralCodeOnce("user_1")
    expect(code).toMatch(/^ATAI-[A-Z0-9]{6}$/)
    await expect(getReferralCode("user_1")).resolves.toBe(code)
    expect(h.state.users[0].referralCodeCreatedAt).toEqual(expect.any(Number))
  })

  it("refuses a second creation for the same account", async () => {
    await createReferralCodeOnce("user_1")
    await expect(createReferralCodeOnce("user_1")).rejects.toBeInstanceOf(ReferralCodeLockedError)
  })

  it("refuses a second creation even when the first write lost the race", async () => {
    h.users.findOneAndUpdate.mockResolvedValueOnce(null)
    await expect(createReferralCodeOnce("user_1")).rejects.toBeInstanceOf(ReferralCodeLockedError)
  })

  it("accepts one custom code and normalizes it", async () => {
    await expect(createReferralCodeOnce("user_1", "atai-my-name")).resolves.toBe("ATAI-MY-NAME")
    await expect(createReferralCodeOnce("user_1", "ATAI-ANOTHER")).rejects.toBeInstanceOf(ReferralCodeLockedError)
  })

  it("refuses a custom code already used by another account", async () => {
    h.state.users.push({ id: "user_2", referralCode: "ATAI-TAKEN" })
    await expect(createReferralCodeOnce("user_1", "ATAI-TAKEN")).rejects.toThrow("already taken")
  })

  it("refuses an invalid custom code", async () => {
    await expect(createReferralCodeOnce("user_1", "not-a-code")).rejects.toThrow("must start with ATAI-")
  })
})
