import { beforeEach, describe, expect, it, vi } from "vitest"

const h = vi.hoisted(() => {
  class ReferralCodeLockedError extends Error {
    readonly code = "REFERRAL_CODE_LOCKED"
  }
  return {
    requireUser: vi.fn(),
    getReferralCode: vi.fn(),
    createReferralCodeOnce: vi.fn(),
    getReferralStats: vi.fn(),
    getReferralsByReferrer: vi.fn(),
    getRewardSettings: vi.fn(),
    ReferralCodeLockedError,
  }
})

vi.mock("@/lib/auth/session", () => ({ requireUser: h.requireUser }))
vi.mock("@/lib/referrals/referrals", () => ({
  getReferralCode: h.getReferralCode,
  createReferralCodeOnce: h.createReferralCodeOnce,
  getReferralStats: h.getReferralStats,
  getReferralsByReferrer: h.getReferralsByReferrer,
  normalizeCustomReferralCode: (input: string) => {
    const code = input.trim().toUpperCase()
    return /^ATAI-[A-Z0-9](?:[A-Z0-9-]{1,28}[A-Z0-9])$/.test(code) ? code : null
  },
  ReferralCodeLockedError: h.ReferralCodeLockedError,
}))
vi.mock("@/lib/env", () => ({ getPublicBaseUrl: () => "https://atai.ink" }))
vi.mock("@/lib/billing/runtime-config", () => ({ getRewardSettings: h.getRewardSettings }))

import { GET, POST } from "./route"

function request(body: unknown) {
  return new Request("http://localhost/api/referrals", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  })
}

beforeEach(() => {
  vi.clearAllMocks()
  h.requireUser.mockResolvedValue({ id: "user_1", email: "founder@example.com" })
  h.getReferralCode.mockResolvedValue(null)
  h.createReferralCodeOnce.mockResolvedValue("ATAI-ABC123")
  h.getReferralStats.mockResolvedValue({ totalReferrals: 0 })
  h.getReferralsByReferrer.mockResolvedValue([])
  h.getRewardSettings.mockResolvedValue({ referralVerificationReward: 500, referralMilestoneReward: 1500, referralSignupBonus: 500, referralMilestoneThreshold: 75000 })
})

describe("GET /api/referrals", () => {
  it("returns no link until the account creates one", async () => {
    const response = await GET()
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.data.referralCode).toBeNull()
    expect(body.data.referralLink).toBeNull()
    expect(h.createReferralCodeOnce).not.toHaveBeenCalled()
  })

  it("returns the permanent link once it exists", async () => {
    h.getReferralCode.mockResolvedValue("ATAI-ABC123")
    const response = await GET()
    const body = await response.json()

    expect(body.data.referralCode).toBe("ATAI-ABC123")
    expect(body.data.referralLink).toBe("https://atai.ink/register?ref=ATAI-ABC123")
  })
})

describe("POST /api/referrals", () => {
  it("requires the confirmation acknowledgement", async () => {
    const response = await POST(request({ email: "founder@example.com" }))
    expect(response.status).toBe(422)
    expect(h.createReferralCodeOnce).not.toHaveBeenCalled()
  })

  it("requires the account email", async () => {
    const response = await POST(request({ email: "someone@example.com", confirm: true }))
    expect(response.status).toBe(422)
    expect(h.createReferralCodeOnce).not.toHaveBeenCalled()
  })

  it("creates one generated code after confirmation", async () => {
    const response = await POST(request({ email: "founder@example.com", confirm: true }))
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(h.createReferralCodeOnce).toHaveBeenCalledWith("user_1", undefined)
    expect(body.data.referralLink).toBe("https://atai.ink/register?ref=ATAI-ABC123")
  })

  it("generates when the optional code is blank", async () => {
    const response = await POST(request({ email: "founder@example.com", confirm: true, code: "" }))
    expect(response.status).toBe(200)
    expect(h.createReferralCodeOnce).toHaveBeenCalledWith("user_1", undefined)
  })

  it("normalizes a custom code", async () => {
    const response = await POST(request({ email: "founder@example.com", confirm: true, code: "atai-my-name" }))
    expect(response.status).toBe(200)
    expect(h.createReferralCodeOnce).toHaveBeenCalledWith("user_1", "ATAI-MY-NAME")
  })

  it("refuses a second creation with 409", async () => {
    h.createReferralCodeOnce.mockRejectedValue(new h.ReferralCodeLockedError("already has one"))
    const response = await POST(request({ email: "founder@example.com", confirm: true }))
    const body = await response.json()

    expect(response.status).toBe(409)
    expect(body.error.code).toBe("REFERRAL_CODE_LOCKED")
  })
})
