import { beforeEach, describe, expect, it, vi } from "vitest"

const h = vi.hoisted(() => {
  class ReferralLinkLimitError extends Error {
    readonly code = "REFERRAL_LINK_LIMIT"
  }
  class ReferralCodeTakenError extends Error {
    readonly code = "REFERRAL_CODE_TAKEN"
  }
  return {
    requireUser: vi.fn(),
    listReferralLinks: vi.fn(),
    createReferralLink: vi.fn(),
    getReferralStats: vi.fn(),
    getReferralsByReferrer: vi.fn(),
    getRewardSettings: vi.fn(),
    ReferralLinkLimitError,
    ReferralCodeTakenError,
  }
})

vi.mock("@/lib/auth/session", () => ({ requireUser: h.requireUser }))
vi.mock("@/lib/referrals/links", () => ({
  REFERRAL_LINK_LIMIT: 2,
  listReferralLinks: h.listReferralLinks,
  createReferralLink: h.createReferralLink,
  normalizeCustomReferralCode: (input: string) => {
    const code = input.trim().toUpperCase()
    return /^ATAI-[A-Z0-9](?:[A-Z0-9-]{1,28}[A-Z0-9])$/.test(code) ? code : null
  },
  toReferralLinkView: (doc: { id: string; code: string; createdAt: number; updatedAt: number }) => ({
    id: doc.id,
    code: doc.code,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
    canEdit: true,
    locked: false,
    editableUntil: doc.createdAt + 30 * 24 * 60 * 60 * 1000,
  }),
  ReferralLinkLimitError: h.ReferralLinkLimitError,
  ReferralCodeTakenError: h.ReferralCodeTakenError,
}))
vi.mock("@/lib/referrals/referrals", () => ({
  getReferralStats: h.getReferralStats,
  getReferralsByReferrer: h.getReferralsByReferrer,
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

const linkDoc = (id: string, code: string) => ({
  id,
  code,
  createdAt: 1,
  updatedAt: 1,
  canEdit: true,
  locked: false,
  editableUntil: 2,
})

beforeEach(() => {
  vi.clearAllMocks()
  h.requireUser.mockResolvedValue({ id: "user_1", email: "founder@example.com" })
  h.listReferralLinks.mockResolvedValue([linkDoc("l1", "ATAI-ABC123")])
  h.createReferralLink.mockResolvedValue(linkDoc("l2", "ATAI-NEW123"))
  h.getReferralStats.mockResolvedValue({ totalReferrals: 0 })
  h.getReferralsByReferrer.mockResolvedValue([])
  h.getRewardSettings.mockResolvedValue({
    referralVerificationReward: 500,
    referralMilestoneReward: 1500,
    referralSignupBonus: 500,
    referralMilestoneThreshold: 75000,
  })
})

describe("GET /api/referrals", () => {
  it("returns both the list and the first-link compatibility fields", async () => {
    const response = await GET()
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.data.links).toHaveLength(1)
    expect(body.data.links[0].link).toBe("https://atai.ink/register?ref=ATAI-ABC123")
    expect(body.data.limit).toBe(2)
    expect(body.data.referralCode).toBe("ATAI-ABC123")
    expect(h.createReferralLink).not.toHaveBeenCalled()
  })

  it("returns no link for an account that has not created one", async () => {
    h.listReferralLinks.mockResolvedValue([])
    const response = await GET()
    const body = await response.json()

    expect(body.data.links).toEqual([])
    expect(body.data.referralCode).toBeNull()
  })
})

describe("POST /api/referrals", () => {
  it("requires the confirmation acknowledgement", async () => {
    const response = await POST(request({ email: "founder@example.com" }))
    expect(response.status).toBe(422)
    expect(h.createReferralLink).not.toHaveBeenCalled()
  })

  it("requires the account email", async () => {
    const response = await POST(request({ email: "someone@example.com", confirm: true }))
    expect(response.status).toBe(422)
    expect(h.createReferralLink).not.toHaveBeenCalled()
  })

  it("creates a generated code after confirmation", async () => {
    const response = await POST(request({ email: "founder@example.com", confirm: true }))
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(h.createReferralLink).toHaveBeenCalledWith("user_1", undefined)
    expect(body.data.link.link).toBe("https://atai.ink/register?ref=ATAI-NEW123")
  })

  it("generates when the optional code is blank", async () => {
    const response = await POST(request({ email: "founder@example.com", confirm: true, code: "" }))
    expect(response.status).toBe(200)
    expect(h.createReferralLink).toHaveBeenCalledWith("user_1", undefined)
  })

  it("normalizes a custom code", async () => {
    const response = await POST(request({ email: "founder@example.com", confirm: true, code: "atai-my-name" }))
    expect(response.status).toBe(200)
    expect(h.createReferralLink).toHaveBeenCalledWith("user_1", "ATAI-MY-NAME")
  })

  it("refuses a third active link with 409", async () => {
    h.createReferralLink.mockRejectedValue(new h.ReferralLinkLimitError("limit"))
    const response = await POST(request({ email: "founder@example.com", confirm: true }))
    const body = await response.json()

    expect(response.status).toBe(409)
    expect(body.error.code).toBe("REFERRAL_LINK_LIMIT")
  })

  it("refuses a taken code with 422", async () => {
    h.createReferralLink.mockRejectedValue(new h.ReferralCodeTakenError("taken"))
    const response = await POST(request({ email: "founder@example.com", confirm: true, code: "ATAI-TAKEN" }))
    const body = await response.json()

    expect(response.status).toBe(422)
    expect(body.error.code).toBe("REFERRAL_CODE_TAKEN")
  })
})
