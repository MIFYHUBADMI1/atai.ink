import { beforeEach, describe, expect, it, vi } from "vitest"
import { NextRequest } from "next/server"

const mocks = vi.hoisted(() => ({
  requireUser: vi.fn(),
  authorizeBI: vi.fn(),
  getPortfolioOverview: vi.fn(),
}))

vi.mock("@/lib/auth/session", () => ({ requireUser: mocks.requireUser }))
vi.mock("@/lib/billing/entitlements/require", () => ({
  authorizeBI: mocks.authorizeBI,
  entitlementDenial: (check: { allowed: boolean; code?: string; reason?: string } | null) =>
    check && !check.allowed ? { code: check.code ?? "PLAN_LIMIT", message: check.reason ?? "" } : null,
}))
vi.mock("@/lib/finances/platform-finances", () => ({
  getPortfolioOverview: mocks.getPortfolioOverview,
  resolvePortfolioRange: () => 30,
}))

import { GET } from "./route"

beforeEach(() => {
  vi.clearAllMocks()
  mocks.requireUser.mockResolvedValue({ id: "user_1" })
  mocks.authorizeBI.mockResolvedValue(null)
  mocks.getPortfolioOverview.mockResolvedValue({ totals: { creditsCharged: 0 } })
})

describe("GET /api/finances/summary", () => {
  it("refuses portfolio finances when the plan does not include business intelligence", async () => {
    mocks.authorizeBI.mockResolvedValue({
      allowed: false,
      code: "BI_UNAVAILABLE",
      reason: "Business intelligence requires Premium Starter or higher.",
    })

    const response = await GET(new NextRequest("https://atai.ink/api/finances/summary"))

    expect(response.status).toBe(402)
    const body = (await response.json()) as { error: { code: string } }
    expect(body.error.code).toBe("BI_UNAVAILABLE")
    expect(mocks.getPortfolioOverview).not.toHaveBeenCalled()
  })

  it("returns the portfolio overview when the plan includes business intelligence", async () => {
    const response = await GET(new NextRequest("https://atai.ink/api/finances/summary?days=30"))

    expect(response.status).toBe(200)
    expect(mocks.getPortfolioOverview).toHaveBeenCalledWith("user_1", 30)
  })
})
