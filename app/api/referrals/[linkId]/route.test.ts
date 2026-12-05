import { beforeEach, describe, expect, it, vi } from "vitest"

const h = vi.hoisted(() => {
  class ReferralLinkNotFoundError extends Error {
    readonly code = "REFERRAL_LINK_NOT_FOUND"
  }
  class ReferralLinkLockedError extends Error {
    readonly code = "REFERRAL_LINK_LOCKED"
  }
  class ReferralCodeTakenError extends Error {
    readonly code = "REFERRAL_CODE_TAKEN"
  }
  return {
    requireUser: vi.fn(),
    updateReferralLink: vi.fn(),
    deleteReferralLink: vi.fn(),
    ReferralLinkNotFoundError,
    ReferralLinkLockedError,
    ReferralCodeTakenError,
  }
})

vi.mock("@/lib/auth/session", () => ({ requireUser: h.requireUser }))
vi.mock("@/lib/referrals/links", () => ({
  updateReferralLink: h.updateReferralLink,
  deleteReferralLink: h.deleteReferralLink,
  toReferralLinkView: (doc: { id: string; code: string; createdAt: number; updatedAt: number }) => ({
    id: doc.id,
    code: doc.code,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
    canEdit: true,
    locked: false,
    editableUntil: doc.createdAt + 30 * 24 * 60 * 60 * 1000,
  }),
  ReferralLinkNotFoundError: h.ReferralLinkNotFoundError,
  ReferralLinkLockedError: h.ReferralLinkLockedError,
  ReferralCodeTakenError: h.ReferralCodeTakenError,
}))
vi.mock("@/lib/env", () => ({ getPublicBaseUrl: () => "https://atai.ink" }))

import { DELETE, PATCH } from "./route"

const params = Promise.resolve({ linkId: "l1" })

function request(body: unknown) {
  return new Request("http://localhost/api/referrals/l1", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  })
}

const doc = { id: "l1", code: "ATAI-NEW123", createdAt: 1, updatedAt: 2 }

beforeEach(() => {
  vi.clearAllMocks()
  h.requireUser.mockResolvedValue({ id: "user_1", email: "founder@example.com" })
  h.updateReferralLink.mockResolvedValue(doc)
  h.deleteReferralLink.mockResolvedValue(doc)
})

describe("PATCH /api/referrals/:linkId", () => {
  it("updates the code", async () => {
    const response = await PATCH(request({ code: "atai-new123" }), { params })
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(h.updateReferralLink).toHaveBeenCalledWith("user_1", "l1", "atai-new123")
    expect(body.data.link.link).toBe("https://atai.ink/register?ref=ATAI-NEW123")
  })

  it("refuses a locked code with 409", async () => {
    h.updateReferralLink.mockRejectedValue(new h.ReferralLinkLockedError("locked"))
    const response = await PATCH(request({ code: "ATAI-TOO-LATE" }), { params })
    const body = await response.json()

    expect(response.status).toBe(409)
    expect(body.error.code).toBe("REFERRAL_LINK_LOCKED")
  })

  it("returns 404 for another account's link", async () => {
    h.updateReferralLink.mockRejectedValue(new h.ReferralLinkNotFoundError("missing"))
    const response = await PATCH(request({ code: "ATAI-NEW123" }), { params })
    expect(response.status).toBe(404)
  })

  it("returns 422 for a taken code", async () => {
    h.updateReferralLink.mockRejectedValue(new h.ReferralCodeTakenError("taken"))
    const response = await PATCH(request({ code: "ATAI-TAKEN" }), { params })
    const body = await response.json()

    expect(response.status).toBe(422)
    expect(body.error.code).toBe("REFERRAL_CODE_TAKEN")
  })
})

describe("DELETE /api/referrals/:linkId", () => {
  it("deletes the link", async () => {
    const response = await DELETE(new Request("http://localhost/api/referrals/l1"), { params })
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(h.deleteReferralLink).toHaveBeenCalledWith("user_1", "l1")
    expect(body.data.deleted).toBe(true)
  })

  it("returns 404 when the link is missing", async () => {
    h.deleteReferralLink.mockRejectedValue(new h.ReferralLinkNotFoundError("missing"))
    const response = await DELETE(new Request("http://localhost/api/referrals/l1"), { params })
    expect(response.status).toBe(404)
  })
})
