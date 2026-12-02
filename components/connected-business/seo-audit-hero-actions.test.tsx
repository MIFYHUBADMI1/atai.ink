import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn(), message: vi.fn() },
}))

import { SEO_JOURNEY_TARGET_EVENT } from "@/lib/connected-business/seo-journey"

import { SeoAuditHeroActions } from "./seo-audit-hero-actions"

describe("SeoAuditHeroActions", () => {
  it("offers the audit runner as the first action and nothing rail-duplicated", () => {
    const html = renderToStaticMarkup(<SeoAuditHeroActions hasAudit={false} />)

    expect(html).toContain("Run the audit")
    expect(html).not.toContain("Re-run the audit")
    expect(html).not.toContain("Run the crawl")
    expect(html).not.toContain("Download fix brief")
    expect(html).not.toContain('href="/business/')
    expect(html).not.toContain("#seo-audit")
  })

  it("re-labels the trigger when an audit already exists", () => {
    const html = renderToStaticMarkup(<SeoAuditHeroActions hasAudit />)
    expect(html).toContain("Re-run the audit")
  })

  it("offers copy, download and the audit trigger once an analysis exists", () => {
    const input = {
      businessName: "Atai Study",
      siteUrl: "https://study.atai.ink/",
      journey: { businessId: "biz_1", hostname: "study.atai.ink" },
      reading: null,
      assessment: null,
      audit: null,
    } as never
    const html = renderToStaticMarkup(<SeoAuditHeroActions hasAudit briefInput={input} />)

    expect(html).toContain("Copy SEO findings")
    expect(html).toContain("Re-run the audit")
    expect(html).toContain("Download fix brief")
    // Secondary actions first, the primary audit trigger last.
    expect(html.indexOf("Copy SEO findings")).toBeLessThan(html.indexOf("Download fix brief"))
    expect(html.indexOf("Download fix brief")).toBeLessThan(html.indexOf("Re-run the audit"))
  })

  it("shares one event name with the journey", () => {
    expect(SEO_JOURNEY_TARGET_EVENT).toBe("atai:seo-journey:target")
  })
})
