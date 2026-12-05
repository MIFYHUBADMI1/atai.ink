import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

const h = vi.hoisted(() => ({
  data: {} as Record<string, unknown>,
}))

vi.mock("swr", () => ({
  default: () => ({ data: h.data, error: null, isLoading: false, mutate: vi.fn() }),
}))
vi.mock("@/lib/client/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/client/api")>()
  return { ...actual, useSession: () => ({ session: { user: { email: "founder@example.com" } } }) }
})

import { ReferralDashboard } from "./referral-dashboard"

const now = Date.now()
const link = (id: string, code: string, overrides: Record<string, unknown> = {}) => ({
  id,
  code,
  link: `https://atai.ink/register?ref=${code}`,
  createdAt: now,
  updatedAt: now,
  canEdit: true,
  locked: false,
  editableUntil: now + 30 * 24 * 60 * 60 * 1000,
  legacy: false,
  ...overrides,
})

const base = {
  links: [],
  limit: 2,
  stats: {
    totalReferrals: 0,
    successfulReferrals: 0,
    pendingReferrals: 0,
    verificationRewards: 0,
    milestoneRewards: 0,
    totalCreditsEarned: 0,
  },
  referrals: [],
  rewards: {
    referralVerificationReward: 500,
    referralMilestoneReward: 1500,
    referralSignupBonus: 500,
    referralMilestoneThreshold: 75000,
  },
}

beforeEach(() => {
  h.data = { ...base, links: [] }
})

describe("ReferralDashboard", () => {
  it("offers creation when the account has no links", () => {
    const html = renderToStaticMarkup(createElement(ReferralDashboard))
    expect(html).toContain("No referral links yet")
    expect(html).toContain("Create referral link")
    expect(html).toContain("0 of 2 used")
    expect(html).not.toContain("Both links are in use")
  })

  it("shows one editable link and still offers the second slot", () => {
    h.data = { ...base, links: [link("l1", "ATAI-ABC123")] }
    const html = renderToStaticMarkup(createElement(ReferralDashboard))
    expect(html).toContain("https://atai.ink/register?ref=ATAI-ABC123")
    expect(html).toContain("Editable until")
    expect(html).toContain("Edit")
    expect(html).toContain("Delete")
    expect(html).toContain("Create referral link")
    expect(html).toContain("1 of 2 used")
  })

  it("locks a code after 30 days but still offers deletion", () => {
    h.data = {
      ...base,
      links: [link("l1", "ATAI-OLD123", { canEdit: false, locked: true, createdAt: now - 31 * 24 * 60 * 60 * 1000 })],
    }
    const html = renderToStaticMarkup(createElement(ReferralDashboard))
    expect(html).toContain("Code locked after 30 days")
    expect(html).toContain("Delete")
    expect(html).not.toContain("Editable until")
    expect(html).not.toContain(">Edit<")
  })

  it("labels a link carried over from the old automatic setup", () => {
    h.data = { ...base, links: [link("l1", "ATAI-LEGACY", { legacy: true })] }
    const html = renderToStaticMarkup(createElement(ReferralDashboard))
    expect(html).toContain("old automatic setup")
    expect(html).toContain("Delete")
  })

  it("stops offering creation when both slots are used", () => {
    h.data = { ...base, links: [link("l1", "ATAI-ONE123"), link("l2", "ATAI-TWO123")] }
    const html = renderToStaticMarkup(createElement(ReferralDashboard))
    expect(html).toContain("Both links are in use. Delete one to create another.")
    expect(html).not.toContain("Create referral link")
  })
})
