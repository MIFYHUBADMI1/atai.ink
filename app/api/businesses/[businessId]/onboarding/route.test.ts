import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  requireUser: vi.fn(),
  requireWorkspace: vi.fn(),
  markOnboardingStepComplete: vi.fn(),
  unmarkOnboardingStepComplete: vi.fn(),
}))

vi.mock("@/lib/auth/session", () => ({ requireUser: mocks.requireUser }))
vi.mock("@/lib/business/http", () => ({
  requireWorkspace: mocks.requireWorkspace,
  actorOf: (user: { id: string }) => ({ kind: "user", id: user.id }),
}))
vi.mock("@/lib/connected-business/onboarding", () => ({
  markOnboardingStepComplete: mocks.markOnboardingStepComplete,
  unmarkOnboardingStepComplete: mocks.unmarkOnboardingStepComplete,
}))

import { DELETE, POST } from "./route"

const params = { params: Promise.resolve({ businessId: "biz_1" }) }

function request(method: string, body: unknown = {}): Request {
  return new Request("https://atai.ink/api/businesses/biz_1/onboarding", {
    method,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  })
}

describe("/api/businesses/[businessId]/onboarding", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.requireUser.mockResolvedValue({ id: "user_1" })
    mocks.requireWorkspace.mockResolvedValue(undefined)
    mocks.markOnboardingStepComplete.mockResolvedValue(undefined)
    mocks.unmarkOnboardingStepComplete.mockResolvedValue(undefined)
  })

  it("marks a step complete for the acting member", async () => {
    const response = await POST(request("POST", { stepId: "analytics" }), params)

    expect(response.status).toBe(200)
    expect(mocks.markOnboardingStepComplete).toHaveBeenCalledWith({
      businessId: "biz_1",
      actor: { kind: "user", id: "user_1" },
      stepId: "analytics",
    })
  })

  it("rejects a request with no step id", async () => {
    const response = await POST(request("POST", {}), params)

    expect(response.status).toBe(422)
    expect(mocks.markOnboardingStepComplete).not.toHaveBeenCalled()
  })

  it("clears a mark", async () => {
    const response = await DELETE(request("DELETE", { stepId: "analytics" }), params)

    expect(response.status).toBe(200)
    expect(mocks.unmarkOnboardingStepComplete).toHaveBeenCalledWith({
      businessId: "biz_1",
      actor: { kind: "user", id: "user_1" },
      stepId: "analytics",
    })
  })
})
