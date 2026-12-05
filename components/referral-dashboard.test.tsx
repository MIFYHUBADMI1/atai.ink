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

const base = {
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
  h.data = { ...base, referralCode: null, referralLink: null }
})

describe("ReferralDashboard", () => {
  it("offers creation until the account has its one link", () => {
    const html = renderToStaticMarkup(createElement(ReferralDashboard))
    expect(html).toContain("You haven&#x27;t created your referral link yet")
    expect(html).toContain("Create referral link")
    expect(html).toContain("Each account can create one link, once.")
    expect(html).not.toContain("Your code:")
  })

  it("shows the permanent link and support path, with no edit form", () => {
    h.data = { ...base, referralCode: "ATAI-ABC123", referralLink: "https://atai.ink/register?ref=ATAI-ABC123" }
    const html = renderToStaticMarkup(createElement(ReferralDashboard))
    expect(html).toContain("https://atai.ink/register?ref=ATAI-ABC123")
    expect(html).toContain("only referral link for this account")
    expect(html).toContain("mailto:support@atai.ink")
    expect(html).not.toContain("Auto-generate")
    expect(html).not.toContain("Save code")
  })
})
