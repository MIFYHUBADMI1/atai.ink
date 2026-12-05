import { beforeEach, describe, expect, it, vi } from "vitest"

type Link = {
  id: string
  userId: string
  code: string
  slot: 1 | 2
  createdAt: number
  updatedAt: number
  deletedAt: number | null
}
type User = {
  id: string
  email?: string
  referralCode?: string
  referralCodeCreatedAt?: number
  createdAt?: number
  updatedAt?: number
}
type LinkFilter = {
  id?: string | { $ne?: string }
  userId?: string
  code?: string
  deletedAt?: null
}
type UserFilter = {
  id?: string | { $ne?: string }
  referralCode?: string
  deletedAt?: { $exists: false }
}
type Update = { $set?: Partial<Link & User>; $unset?: Record<string, string> }

const h = vi.hoisted(() => {
  const state = { links: [] as Link[], users: [] as User[] }

  function matchId(value: string | undefined, filter: string | { $ne?: string } | undefined) {
    if (filter === undefined) return true
    if (typeof filter === "string") return value === filter
    return filter.$ne === undefined || value !== filter.$ne
  }

  function matchLink(link: Link, filter: LinkFilter) {
    if (!matchId(link.id, filter.id)) return false
    if (filter.userId !== undefined && link.userId !== filter.userId) return false
    if (filter.code !== undefined && link.code !== filter.code) return false
    if (filter.deletedAt === null && link.deletedAt !== null) return false
    return true
  }

  function matchUser(user: User, filter: UserFilter) {
    if (!matchId(user.id, filter.id)) return false
    if (filter.referralCode !== undefined && user.referralCode !== filter.referralCode) return false
    if (filter.deletedAt?.$exists === false && "deletedAt" in user) return false
    return true
  }

  const links = {
    find: vi.fn((filter: LinkFilter) => {
      const found = state.links.filter((link) => matchLink(link, filter))
      return { sort: () => ({ toArray: async () => found }) }
    }),
    findOne: vi.fn(async (filter: LinkFilter) => state.links.find((link) => matchLink(link, filter)) ?? null),
    insertOne: vi.fn(async (doc: Link) => {
      if (doc.deletedAt === null) {
        const duplicate = state.links.some(
          (link) =>
            link.deletedAt === null &&
            (link.code === doc.code || (link.userId === doc.userId && link.slot === doc.slot)),
        )
        if (duplicate) throw new Error("E11000 duplicate key error collection: referral_links code_1")
      }
      state.links.push(doc)
    }),
    findOneAndUpdate: vi.fn(async (filter: LinkFilter, update: Update) => {
      const link = state.links.find((candidate) => matchLink(candidate, filter))
      if (!link) return null
      Object.assign(link, update.$set)
      return link
    }),
  }

  const users = {
    findOne: vi.fn(async (filter: UserFilter) => state.users.find((user) => matchUser(user, filter)) ?? null),
    updateOne: vi.fn(async (filter: UserFilter, update: Update) => {
      const user = state.users.find((candidate) => matchUser(candidate, filter))
      if (!user) return
      Object.assign(user, update.$set)
      for (const key of Object.keys(update.$unset ?? {})) delete (user as Record<string, unknown>)[key]
    }),
  }

  return { state, links, users }
})

vi.mock("@/lib/db/collections", () => ({
  ensureIndexes: async () => {},
  referralLinksCol: async () => h.links,
  usersCol: async () => h.users,
  referralsCol: async () => ({}),
  buildRunsCol: async () => ({}),
}))
vi.mock("@/lib/db/mongodb", () => ({ getMongoClient: async () => ({ startSession: () => ({}) }) }))
vi.mock("@/lib/billing/credit-service", () => ({ grantCredits: vi.fn() }))
vi.mock("@/lib/billing/runtime-config", () => ({ getRewardSettings: vi.fn() }))
vi.mock("@/lib/logging/logger", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }))
vi.mock("@/lib/email/mailer", () => ({ sendMail: vi.fn() }))
vi.mock("@/lib/email/templates", () => ({ referralWelcomeEmail: vi.fn() }))
vi.mock("@/lib/env", () => ({ isSmtpConfigured: () => false }))

import {
  createReferralLink,
  deleteReferralLink,
  listReferralLinks,
  REFERRAL_CODE_EDIT_WINDOW_MS,
  ReferralCodeTakenError,
  ReferralLinkLimitError,
  ReferralLinkLockedError,
  resolveReferralLinkOwner,
  updateReferralLink,
} from "./links"

const DAY = 24 * 60 * 60 * 1000

beforeEach(() => {
  vi.clearAllMocks()
  h.state.links = []
  h.state.users = [{ id: "user_1", email: "founder@example.com", createdAt: Date.now() }]
})

describe("referral links", () => {
  it("creates up to two links and refuses a third", async () => {
    const first = await createReferralLink("user_1")
    const second = await createReferralLink("user_1")
    expect(first.slot).toBe(1)
    expect(second.slot).toBe(2)
    await expect(createReferralLink("user_1")).rejects.toBeInstanceOf(ReferralLinkLimitError)
    expect(await listReferralLinks("user_1")).toHaveLength(2)
  })

  it("frees a slot when a link is deleted", async () => {
    const first = await createReferralLink("user_1")
    await createReferralLink("user_1")
    await deleteReferralLink("user_1", first.id)
    expect(await listReferralLinks("user_1")).toHaveLength(1)
    const replacement = await createReferralLink("user_1")
    expect(replacement.slot).toBe(1)
    expect(await listReferralLinks("user_1")).toHaveLength(2)
  })

  it("updates a code inside the 30-day window", async () => {
    const link = await createReferralLink("user_1")
    const updated = await updateReferralLink("user_1", link.id, "atai-new-name")
    expect(updated.code).toBe("ATAI-NEW-NAME")
    expect(await listReferralLinks("user_1")).toEqual([
      expect.objectContaining({ id: link.id, code: "ATAI-NEW-NAME", canEdit: true }),
    ])
  })

  it("locks the code after 30 days but still allows deletion", async () => {
    const link = await createReferralLink("user_1")
    link.createdAt = Date.now() - REFERRAL_CODE_EDIT_WINDOW_MS - DAY
    expect((await listReferralLinks("user_1"))[0].locked).toBe(true)
    await expect(updateReferralLink("user_1", link.id, "ATAI-TOO-LATE")).rejects.toBeInstanceOf(
      ReferralLinkLockedError,
    )
    await deleteReferralLink("user_1", link.id)
    expect(await listReferralLinks("user_1")).toHaveLength(0)
  })

  it("migrates a legacy code into a deletable link", async () => {
    h.state.users[0].referralCode = "ATAI-LEGACY"
    const links = await listReferralLinks("user_1")
    expect(links).toHaveLength(1)
    expect(links[0].code).toBe("ATAI-LEGACY")
    expect(await resolveReferralLinkOwner("ATAI-LEGACY")).toEqual(h.state.users[0])
    await deleteReferralLink("user_1", links[0].id)
    expect(await resolveReferralLinkOwner("ATAI-LEGACY")).toBeNull()
  })

  it("refuses a code already held by another account", async () => {
    h.state.users.push({ id: "user_2", email: "other@example.com", createdAt: Date.now() })
    await createReferralLink("user_1", "ATAI-SHARED")
    await expect(createReferralLink("user_2", "ATAI-SHARED")).rejects.toBeInstanceOf(ReferralCodeTakenError)
  })

  it("resolves an active collection link to its owner", async () => {
    const link = await createReferralLink("user_1", "atai-share")
    expect(await resolveReferralLinkOwner("ATAI-SHARE")).toEqual(h.state.users[0])
    expect(link.code).toBe("ATAI-SHARE")
  })
})
