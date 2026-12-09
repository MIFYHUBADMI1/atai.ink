import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  requireUser: vi.fn(),
  checkRateLimit: vi.fn(),
  checkProjectOwnership: vi.fn(),
  isStudioWorkspaceEnabled: vi.fn(),
  planDenial: vi.fn(),
  isGenerationConfigured: vi.fn(),
  affordability: vi.fn(),
  charge: vi.fn(),
  refund: vi.fn(),
  generate: vi.fn(),
  list: vi.fn(),
  revise: vi.fn(),
}))

vi.mock("@/lib/api/ai-protection", () => ({
  withAiProtection: (_kind: string, handler: (...args: never[]) => unknown) => handler,
}))
vi.mock("@/lib/auth/session", () => ({ requireUser: mocks.requireUser }))
vi.mock("@/lib/auth/rate-limit", () => ({ checkRateLimit: mocks.checkRateLimit }))
vi.mock("@/lib/runtime/ownership", () => ({ checkProjectOwnership: mocks.checkProjectOwnership }))
vi.mock("@/lib/marketing/feature-flags", () => ({ isStudioWorkspaceEnabled: mocks.isStudioWorkspaceEnabled }))
vi.mock("@/lib/marketing/studio/access", () => ({ marketingStudioDenial: mocks.planDenial }))
vi.mock("@/lib/marketing/studio/generator", () => ({ isGenerationConfigured: mocks.isGenerationConfigured }))
vi.mock("@/lib/marketing/studio/credits", () => ({
  getStudioAffordability: mocks.affordability,
  chargeStudioCredits: mocks.charge,
  refundStudioCredits: mocks.refund,
}))
vi.mock("@/lib/marketing/studio/service", () => ({
  generateMarketingDraft: mocks.generate,
  listContentItems: mocks.list,
  reviseContentItem: mocks.revise,
}))

import { POST } from "./route"

const params = { params: Promise.resolve({ id: "proj_1" }) }

beforeEach(() => {
  vi.clearAllMocks()
  mocks.requireUser.mockResolvedValue({ id: "user_1" })
  mocks.checkRateLimit.mockResolvedValue(undefined)
  mocks.checkProjectOwnership.mockResolvedValue({ ok: true })
  mocks.isStudioWorkspaceEnabled.mockReturnValue(true)
  mocks.isGenerationConfigured.mockReturnValue(true)
  mocks.affordability.mockResolvedValue({ cost: 10, available: 100, affordable: true })
  mocks.charge.mockResolvedValue(true)
})

describe("content studio plan enforcement", () => {
  it("refuses a plan without Marketing Studio before it charges or generates", async () => {
    mocks.planDenial.mockResolvedValue({
      code: "MARKETING_STUDIO_UNAVAILABLE",
      message: "Marketing Studio requires Premium Starter or higher.",
    })
    const response = await POST(
      new Request("http://localhost/api/projects/proj_1/content-studio", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ template: "landing_hero" }),
      }),
      params,
    )
    expect(response.status).toBe(402)
    await expect(response.json()).resolves.toMatchObject({
      ok: false,
      error: { code: "PLAN_LIMIT", message: "Marketing Studio requires Premium Starter or higher." },
    })
    expect(mocks.charge).not.toHaveBeenCalled()
    expect(mocks.generate).not.toHaveBeenCalled()
  })

  it("still generates when the plan includes the studio", async () => {
    mocks.planDenial.mockResolvedValue(null)
    mocks.generate.mockResolvedValue({ contentId: "content_1", projectId: "proj_1", template: "landing_hero", title: "Hero", body: "Copy", version: 1 })
    const response = await POST(
      new Request("http://localhost/api/projects/proj_1/content-studio", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ template: "landing_hero" }),
      }),
      params,
    )
    expect(response.status).toBe(200)
    expect(mocks.charge).toHaveBeenCalledWith("user_1", "proj_1")
    expect(mocks.generate).toHaveBeenCalled()
  })
})
