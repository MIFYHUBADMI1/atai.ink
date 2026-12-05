import { beforeEach, describe, expect, it, vi } from "vitest"

const {
  requireUser,
  checkRateLimit,
  checkProjectOwnership,
  createAdRequest,
  notifyAdRequestSubmitted,
  keepAlive,
  authorizeAds,
} = await vi.hoisted(() => ({
  requireUser: vi.fn(),
  checkRateLimit: vi.fn(),
  checkProjectOwnership: vi.fn(),
  createAdRequest: vi.fn(),
  notifyAdRequestSubmitted: vi.fn(),
  keepAlive: vi.fn(),
  authorizeAds: vi.fn(),
}))

vi.mock("@/lib/auth/session", () => ({ requireUser }))
vi.mock("@/lib/auth/rate-limit", () => ({ checkRateLimit }))
vi.mock("@/lib/runtime/ownership", () => ({ checkProjectOwnership }))
vi.mock("@/lib/marketing/ads/requests", () => ({ createAdRequest, listAdRequests: vi.fn() }))
vi.mock("@/lib/marketing/ads/request-notifications", () => ({ notifyAdRequestSubmitted }))
vi.mock("@/lib/server/keep-alive", () => ({ keepAlive }))
vi.mock("@/lib/billing/entitlements/require", () => ({
  authorizeAds,
  entitlementDenial: (check: unknown) => check ?? null,
}))

import { POST } from "@/app/api/projects/[id]/ads/requests/route"

const body = {
  idempotencyKey: "key_123456",
  submission: {
    business: { name: "Northwind Coffee", liveUrl: "https://northwind.coffee" },
    promote: { pitch: "We roast beans in Leeds." },
    audience: {},
    preferences: {},
    assets: [],
    creation: { mode: "use_existing" },
    confirmations: {
      urlCorrect: true,
      infoAccurate: true,
      assetsAuthorized: true,
      manualExecutionUnderstood: true,
      noGuarantees: true,
      noAutoApproval: true,
    },
  },
}

beforeEach(() => {
  vi.clearAllMocks()
  requireUser.mockResolvedValue({ id: "user_1", email: "ada@example.com", name: "Ada" })
  checkRateLimit.mockResolvedValue(undefined)
  checkProjectOwnership.mockResolvedValue({ ok: true })
  createAdRequest.mockResolvedValue({ id: "adreq_1", status: "submitted", submittedAt: 1 })
  authorizeAds.mockResolvedValue(null)
})

describe("POST /api/projects/[id]/ads/requests", () => {
  it("labels a project-workspace submission as the project surface", async () => {
    const response = await POST(
      new Request("https://atai.ink/api/projects/proj_1/ads/requests", {
        method: "POST",
        body: JSON.stringify(body),
      }),
      { params: Promise.resolve({ id: "proj_1" }) },
    )

    expect(response.status).toBe(200)
    expect(createAdRequest).toHaveBeenCalledWith(
      expect.objectContaining({ userId: "user_1", projectId: "proj_1", surface: "project" }),
    )
  })

  it("refuses an ad request when the plan does not include advertising", async () => {
    authorizeAds.mockResolvedValue({
      allowed: false,
      code: "ADS_UNAVAILABLE",
      reason: "Advertising requires the Growth plan.",
    })

    const response = await POST(
      new Request("https://atai.ink/api/projects/proj_1/ads/requests", {
        method: "POST",
        body: JSON.stringify(body),
      }),
      { params: Promise.resolve({ id: "proj_1" }) },
    )

    expect(response.status).toBe(402)
    expect(createAdRequest).not.toHaveBeenCalled()
  })
})
