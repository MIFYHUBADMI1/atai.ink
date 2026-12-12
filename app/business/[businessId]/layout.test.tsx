import { renderToStaticMarkup } from "react-dom/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  getCurrentUser: vi.fn(),
  businessWorkspaceAccess: vi.fn(),
  requireBusinessAccess: vi.fn(),
  notFound: vi.fn(),
  redirect: vi.fn(),
}))

vi.mock("@/lib/auth/session", () => ({ getCurrentUser: mocks.getCurrentUser }))
vi.mock("@/lib/business/flags", () => ({ businessWorkspaceAccess: mocks.businessWorkspaceAccess }))
vi.mock("@/lib/business/access", () => ({ requireBusinessAccess: mocks.requireBusinessAccess }))
vi.mock("next/navigation", () => ({ notFound: mocks.notFound, redirect: mocks.redirect }))
vi.mock("@/components/connected-business/business-shell", () => ({
  BusinessShell: ({ children }: { children: React.ReactNode }) => <div data-testid="shell">{children}</div>,
}))
vi.mock("@/components/connected-business/page-ui", () => ({
  EmptyPanel: ({ title, description }: { title: string; description: string }) => (
    <div>
      <h1>{title}</h1>
      <p>{description}</p>
    </div>
  ),
}))

import { AppError } from "@/lib/errors"

import BusinessLayout from "./layout"

const params = Promise.resolve({ businessId: "biz_1" })

describe("BusinessLayout", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.getCurrentUser.mockResolvedValue({ id: "u1", emailVerified: true })
    mocks.businessWorkspaceAccess.mockResolvedValue({ enabled: true })
    mocks.notFound.mockImplementation(() => {
      throw new Error("NEXT_NOT_FOUND")
    })
    mocks.redirect.mockImplementation(() => {
      throw new Error("NEXT_REDIRECT")
    })
  })

  it("explains a plan refusal instead of rendering a missing page", async () => {
    mocks.requireBusinessAccess.mockRejectedValue(
      new AppError("PLAN_LIMIT", "Your plan does not include this workspace.", 402),
    )

    const html = renderToStaticMarkup(
      await BusinessLayout({ children: <div>page</div>, params }),
    )

    expect(html).toContain("The connected-business workspace is not on this plan")
    expect(html).toContain("Your plan does not include this workspace.")
    expect(html).toContain("Sealed")
    expect(mocks.notFound).not.toHaveBeenCalled()
  })

  it("does not disguise a permission refusal as a 404", async () => {
    mocks.requireBusinessAccess.mockRejectedValue(new AppError("BUSINESS_FORBIDDEN", "Not allowed.", 403))

    await expect(BusinessLayout({ children: <div>page</div>, params })).rejects.toMatchObject({
      code: "BUSINESS_FORBIDDEN",
    })
    expect(mocks.notFound).not.toHaveBeenCalled()
  })

  it("still answers 404 for a business the caller cannot see", async () => {
    mocks.requireBusinessAccess.mockRejectedValue(new AppError("NOT_FOUND", "Missing.", 404))

    await expect(BusinessLayout({ children: <div>page</div>, params })).rejects.toThrow("NEXT_NOT_FOUND")
    expect(mocks.notFound).toHaveBeenCalled()
  })
})
