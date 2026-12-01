import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}))
vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn(), message: vi.fn() },
}))

import { SeoConversionJourney } from "./seo-journey"
import { buildSeoJourney } from "@/lib/connected-business/seo-journey"
import { emptyProductSummary } from "@/lib/analytics/product/summary"
import type { BusinessAssessment, IntakeWebsiteReading } from "@/lib/types/business-intake"

const reading: IntakeWebsiteReading = {
  capturedAt: 2_000_000,
  digest: "Home",
  finalUrl: "https://example.com/",
  pagesRead: 1,
  charsRead: 200,
  pages: [{ url: "https://example.com/", title: "Home", headings: ["A calmer way to work"], excerpt: "Home", chars: 200 }],
}

const assessment: BusinessAssessment = {
  generatedAt: 3_000_000,
  understanding: "A small studio.",
  priorities: [],
  strengths: [],
  challenges: [],
  growthOpportunities: [],
  technicalOpportunities: [],
  marketingOpportunities: [],
  actionPlan: [],
  openQuestions: [],
  evidence: { websiteAnalysed: true, pagesCrawled: 1, ownerDescription: true, domainVerified: true },
}

describe("SeoConversionJourney", () => {
  it("starts with Stage 01 and does not render the later stages below it", () => {
    const analytics = emptyProductSummary(30)
    const journey = buildSeoJourney({
      businessId: "biz_1",
      hostname: "example.com",
      verified: true,
      reading,
      assessment,
      auditStatus: null,
      report: null,
      analytics,
      auditEnabled: true,
      auditReady: true,
    })
    const html = renderToStaticMarkup(
      <SeoConversionJourney
        businessId="biz_1"
        journey={journey}
        reading={reading}
        assessment={assessment}
        auditPanel={{
          enabled: true,
          ready: true,
          notReadyMessage: "",
          cost: 10,
          available: 100,
          latest: null,
        }}
      />,
    )
    expect(html).toContain("Stage 01")
    expect(html).toContain("Fresh evidence, collected in order")
    expect(html).toContain("Run deep audit")
    expect(html).toContain("Reading + audit · example.com")
    expect(html).toContain("Reading results")
    expect(html).toContain("Continue to Understand the Business")
    expect(html).not.toContain("No audit yet")
    expect(html).not.toContain("Read again")
    expect(html).not.toContain("Now that the evidence is in")
    expect(html).not.toContain("Suggestion files")
  })

  it("shows stored reading and audit results without the empty audit card", () => {
    const analytics = emptyProductSummary(30)
    const journey = buildSeoJourney({
      businessId: "biz_1",
      hostname: "example.com",
      verified: true,
      reading,
      assessment,
      auditStatus: "completed",
      report: null,
      analytics,
      auditEnabled: true,
      auditReady: true,
    })
    const html = renderToStaticMarkup(
      <SeoConversionJourney
        businessId="biz_1"
        journey={journey}
        reading={reading}
        assessment={assessment}
        auditPanel={{
          enabled: true,
          ready: true,
          notReadyMessage: "",
          cost: 10,
          available: 100,
          latest: {
            url: "https://example.com/",
            status: "completed",
            score: { pass: 4, fail: 1, notObserved: 0 },
            pagesCrawled: 1,
            findings: [{ id: "title", label: "Title tag", status: "fail", observed: "Home" }],
            fromCache: false,
            createdAt: 5_000,
          },
        }}
      />,
    )

    expect(html).toContain("Reading results")
    expect(html).toContain("Deep SEO audit results")
    expect(html).toContain("Title tag")
    expect(html).toContain("1 to improve")
    expect(html).not.toContain("No audit yet")
  })
})
