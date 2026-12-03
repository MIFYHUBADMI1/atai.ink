import { describe, expect, it, vi } from "vitest"
import { renderToStaticMarkup } from "react-dom/server"

vi.mock("@/components/site-header", () => ({ SiteHeader: () => null }))
vi.mock("@/components/site-footer", () => ({ SiteFooter: () => null }))

import AdvertisingTermsPage from "@/app/advertising-terms/page"

describe("advertising terms page", () => {
  it("states the data used, what is never used, the campaign terms and the contact", () => {
    const html = renderToStaticMarkup(<AdvertisingTermsPage />)

    expect(html).toContain("analytics aggregates")
    expect(html).toContain("passwords or authentication secrets")
    expect(html).toContain("Refund Policy")
    expect(html).toContain("executed manually")
    expect(html).toContain("support@atai.ink")
  })
})
