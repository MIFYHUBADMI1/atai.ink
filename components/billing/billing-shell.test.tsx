import { describe, expect, it, vi } from "vitest"
import { createElement, type ReactNode } from "react"
import { renderToStaticMarkup } from "react-dom/server"

vi.mock("next/navigation", () => ({
  usePathname: () => "/settings/billing/compare",
}))

vi.mock("@/components/auth/auth-gate", () => ({
  AuthGate: ({ children }: { children?: ReactNode }) => <>{children}</>,
}))

vi.mock("@/components/account-menu", () => ({
  AccountMenu: () => <span>account</span>,
}))

vi.mock("@/components/theme-toggle", () => ({
  ThemeToggle: () => <span>theme</span>,
}))

vi.mock("@/components/brand-logo", () => ({
  BrandLogo: () => <span>Atai</span>,
}))

import { BillingShell } from "./billing-shell"

describe("BillingShell", () => {
  it("renders only the billing navigation, not the workspace sidebar", () => {
    const html = renderToStaticMarkup(
      createElement(BillingShell, { title: "Compare plans" }, <p>content</p>),
    )

    expect(html).toContain("Billing &amp; credits")
    expect(html).toContain("Compare plans")
    expect(html).toContain("Settings")
    expect(html).toContain("Dashboard")
    expect(html).not.toContain("All businesses")
    expect(html).not.toContain("Co-founder")
    expect(html).not.toContain("Home")
  })
})
