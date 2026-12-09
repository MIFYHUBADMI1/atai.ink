import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("@/lib/billing/entitlements/require", () => ({
  authorizeSeo: vi.fn(async () => null),
  entitlementDenial: (check: unknown) => check ?? null,
}))


import { AppError } from "@/lib/errors"

vi.mock("server-only", () => ({}))

const mocks = vi.hoisted(() => ({
  requireUser: vi.fn(),
  requireWorkspace: vi.fn(),
  checkRateLimit: vi.fn(),
  actorOf: vi.fn(() => ({ kind: "user", id: "member-1" })),
  resolveBusinessAnchor: vi.fn(),
  requestSeoSuggestion: vi.fn(),
  generateSeoSuggestion: vi.fn(),
  listSeoSuggestionSummaries: vi.fn(),
  getAvailableCredits: vi.fn(),
  keepAlive: vi.fn(),
}))

vi.mock("@/lib/auth/session", () => ({ requireUser: mocks.requireUser }))
vi.mock("@/lib/auth/rate-limit", () => ({ checkRateLimit: mocks.checkRateLimit }))
vi.mock("@/lib/business/http", () => ({ requireWorkspace: mocks.requireWorkspace, actorOf: mocks.actorOf }))
vi.mock("@/lib/connected-business/anchor", () => ({ resolveBusinessAnchor: mocks.resolveBusinessAnchor }))
vi.mock("@/lib/connected-business/seo-suggestions", () => ({
  requestSeoSuggestion: mocks.requestSeoSuggestion,
  generateSeoSuggestion: mocks.generateSeoSuggestion,
  listSeoSuggestionSummaries: mocks.listSeoSuggestionSummaries,
}))
vi.mock("@/lib/billing/credit-service", () => ({ getAvailableCredits: mocks.getAvailableCredits }))
vi.mock("@/lib/server/keep-alive", () => ({ keepAlive: mocks.keepAlive }))
vi.mock("@/lib/api/ai-protection", () => ({
  withAiProtection: (_kind: string, handler: unknown) => handler,
}))

import { GET, POST } from "./route"

const BUSINESS_ID = "biz-1"
const suggestion = {
  id: "seos_1",
  scope: "page" as const,
  pagePath: "/pricing",
  title: "Suggestion — /pricing",
  status: "queued" as const,
  implementationStatus: "proposed" as const,
  createdAt: 1,
  updatedAt: 1,
}

function request(body: unknown = {}): Request {
  return new Request(`https://app.example/api/businesses/${BUSINESS_ID}/seo-suggestions`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  })
}

const params = Promise.resolve({ businessId: BUSINESS_ID })

describe("business SEO suggestion routes", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.requireUser.mockResolvedValue({ id: "member-1", featurePreferences: {} })
    mocks.requireWorkspace.mockResolvedValue({ enabled: true })
    mocks.resolveBusinessAnchor.mockResolvedValue({ businessId: BUSINESS_ID, projectId: "project-1" })
    mocks.requestSeoSuggestion.mockResolvedValue({ suggestion, started: true })
    mocks.listSeoSuggestionSummaries.mockResolvedValue([suggestion])
    mocks.getAvailableCredits.mockResolvedValue(100)
    mocks.generateSeoSuggestion.mockResolvedValue(undefined)
  })

  it("resolves the business server-side and starts one generation", async () => {
    const response = await POST(request({ scope: "page", pagePath: "/pricing" }), { params })
    const body = (await response.json()) as { ok: boolean; data: { suggestion: typeof suggestion; started: boolean } }

    expect(response.status).toBe(200)
    expect(body.data.started).toBe(true)
    expect(mocks.resolveBusinessAnchor).toHaveBeenCalledWith({
      businessId: BUSINESS_ID,
      actor: { kind: "user", id: "member-1" },
      permission: "growth.publish",
    })
    expect(mocks.requestSeoSuggestion).toHaveBeenCalledWith({
      businessId: BUSINESS_ID,
      actor: { kind: "user", id: "member-1" },
      userId: "member-1",
      scope: "page",
      pagePath: "/pricing",
    })
    expect(mocks.generateSeoSuggestion).toHaveBeenCalledWith("seos_1")
    expect(mocks.keepAlive).toHaveBeenCalledTimes(1)
  })

  it("charges the flat SEO Specialist price, not the account's chat tier", async () => {
    mocks.getAvailableCredits.mockResolvedValue(15)

    const response = await POST(request({ scope: "site" }), { params })
    const body = (await response.json()) as { error: { meta?: { required: number } } }

    expect(response.status).toBe(402)
    expect(body.error.meta?.required).toBe(20)
    expect(mocks.requestSeoSuggestion).not.toHaveBeenCalled()
  })

  it("refuses before creating a file when the balance is short", async () => {
    mocks.getAvailableCredits.mockResolvedValue(2)

    const response = await POST(request({ scope: "site" }), { params })
    const body = (await response.json()) as { error: { code: string; meta?: { required: number; available: number } } }

    expect(response.status).toBe(402)
    expect(body.error.code).toBe("INSUFFICIENT_CREDITS")
    expect(body.error.meta).toMatchObject({ required: 20, available: 2 })
    expect(mocks.requestSeoSuggestion).not.toHaveBeenCalled()
    expect(mocks.keepAlive).not.toHaveBeenCalled()
  })

  it("does not start a second generation when the same request already exists", async () => {
    mocks.requestSeoSuggestion.mockResolvedValue({ suggestion, started: false })

    const response = await POST(request({ scope: "page", pagePath: "/pricing" }), { params })

    expect(response.status).toBe(200)
    expect(mocks.generateSeoSuggestion).not.toHaveBeenCalled()
    expect(mocks.keepAlive).not.toHaveBeenCalled()
  })

  it("returns the existing files through the same authorisation gate", async () => {
    const response = await GET(request(), { params })
    const body = (await response.json()) as { ok: boolean; data: { suggestions: typeof suggestion[] } }

    expect(response.status).toBe(200)
    expect(body.data.suggestions).toHaveLength(1)
    expect(mocks.resolveBusinessAnchor).toHaveBeenCalledWith({
      businessId: BUSINESS_ID,
      actor: { kind: "user", id: "member-1" },
      permission: "growth.read",
    })
  })

  it("does not disclose a business to a non-member", async () => {
    mocks.resolveBusinessAnchor.mockRejectedValue(new AppError("BUSINESS_FORBIDDEN"))

    const response = await POST(request({ scope: "site" }), { params })

    expect(response.status).toBe(403)
    expect(mocks.requestSeoSuggestion).not.toHaveBeenCalled()
    expect(mocks.keepAlive).not.toHaveBeenCalled()
  })
})
