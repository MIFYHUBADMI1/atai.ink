import { renderToStaticMarkup } from "react-dom/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  getCurrentUser: vi.fn(),
  userHasBuiltBusiness: vi.fn(),
  authorizeBI: vi.fn(),
  getPlatformFinances: vi.fn(),
}))

vi.mock("@/lib/auth/session", () => ({ getCurrentUser: mocks.getCurrentUser }))
vi.mock("@/lib/auth/page-guard", () => ({
  requireOnboardedPage: vi.fn(async () => mocks.getCurrentUser()),
  redirectIfPlanlessPage: vi.fn(),
}))
vi.mock("@/lib/dashboard/business-access", () => ({
  userHasBuiltBusiness: mocks.userHasBuiltBusiness,
}))
vi.mock("@/lib/billing/entitlements/require", () => ({
  authorizeBI: mocks.authorizeBI,
  entitlementDenial: (check: { allowed: boolean; code?: string; reason?: string } | null) =>
    check && !check.allowed ? { code: check.code ?? "PLAN_LIMIT", message: check.reason ?? "" } : null,
}))
vi.mock("@/lib/finances/platform-finances", () => ({
  getPlatformFinances: mocks.getPlatformFinances,
}))
vi.mock("@/components/app-header", () => ({ AppHeader: () => <div data-testid="header" /> }))
vi.mock("@/components/finances/platform-finances-view", () => ({
  PlatformFinancesView: () => <div>REAL FINANCES</div>,
}))
vi.mock("next/navigation", () => ({ redirect: vi.fn() }))

import FinancesPage from "./page"

beforeEach(() => {
  vi.clearAllMocks()
  mocks.getCurrentUser.mockResolvedValue({ id: "u1", emailVerified: true })
  mocks.userHasBuiltBusiness.mockResolvedValue(true)
  mocks.authorizeBI.mockResolvedValue(null)
  mocks.getPlatformFinances.mockResolvedValue({})
})

describe("Business finances page", () => {
  it("shows the plan cover and does not read finances when BI is not included", async () => {
    mocks.authorizeBI.mockResolvedValue({
      allowed: false,
      code: "BI_UNAVAILABLE",
      reason: "Business intelligence requires Premium Starter or higher.",
    })

    const html = renderToStaticMarkup(await FinancesPage())

    expect(html).toContain("Business finances")
    expect(html).toContain("Premium Starter")
    expect(html).not.toContain("REAL FINANCES")
    expect(mocks.getPlatformFinances).not.toHaveBeenCalled()
  })

  it("renders the finances when the plan includes BI", async () => {
    const html = renderToStaticMarkup(await FinancesPage())

    expect(html).toContain("REAL FINANCES")
    expect(mocks.getPlatformFinances).toHaveBeenCalledWith("u1")
  })
})
