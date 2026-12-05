import { beforeEach, describe, expect, it, vi } from "vitest"

const h = vi.hoisted(() => ({
  insertOne: vi.fn(),
  findOne: vi.fn(),
  updateOne: vi.fn(),
  ensureNewsletter: vi.fn(),
  grantCredits: vi.fn(),
}))

vi.mock("@/lib/db/collections", () => ({
  ensureIndexes: async () => {},
  usersCol: async () => ({ insertOne: h.insertOne, findOne: h.findOne, updateOne: h.updateOne }),
}))
vi.mock("@/lib/blog/store", () => ({ ensureNewsletterSubscription: h.ensureNewsletter }))
vi.mock("@/lib/billing/credit-service", () => ({ grantCredits: h.grantCredits }))
vi.mock("@/lib/billing/runtime-config", () => ({
  getRewardSettings: async () => ({ welcomeBonus: 500 }),
}))
vi.mock("@/lib/store/store", () => ({
  cryptoId: () => "abc123",
  store: {},
}))

import { createGitHubUser, createGoogleUser, createPasswordUser, touchLastLogin } from "./users"

beforeEach(() => {
  vi.clearAllMocks()
  h.insertOne.mockResolvedValue({})
  h.findOne.mockImplementation(async (filter: { id?: string }) => ({
    id: filter.id ?? "user_abc123",
    email: "new@example.com",
    name: "New",
    credits: 500,
  }))
  h.updateOne.mockResolvedValue({})
  h.ensureNewsletter.mockResolvedValue({ alreadySubscribed: false })
  h.grantCredits.mockResolvedValue(undefined)
})

describe("new-account newsletter subscription", () => {
  it("subscribes a password account", async () => {
    await createPasswordUser({ email: "New@Example.com", name: "New", passwordHash: "hash" })
    expect(h.ensureNewsletter).toHaveBeenCalledWith("new@example.com", "account_signup", "New")
  })

  it("subscribes a Google account", async () => {
    await createGoogleUser({ email: "new@example.com", name: "New", googleId: "g1" })
    expect(h.ensureNewsletter).toHaveBeenCalledWith("new@example.com", "account_signup", "New")
  })

  it("subscribes a GitHub account", async () => {
    await createGitHubUser({
      email: "new@example.com",
      name: "New",
      githubId: "gh1",
      githubUsername: "new",
      githubAccessToken: "token",
    })
    expect(h.ensureNewsletter).toHaveBeenCalledWith("new@example.com", "account_signup", "New")
  })

  it("subscribes an existing account on sign-in without overriding an unsubscribe", async () => {
    await touchLastLogin("user_abc123")
    expect(h.ensureNewsletter).toHaveBeenCalledWith("new@example.com", "account_signin", "New")
  })

  it("never fails registration when the newsletter write fails", async () => {
    h.ensureNewsletter.mockRejectedValue(new Error("newsletter down"))
    await expect(
      createPasswordUser({ email: "new@example.com", name: "New", passwordHash: "hash" }),
    ).resolves.toMatchObject({ email: "new@example.com" })
  })
})
