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
    expect(html).toContain("Continue to Understand the Business")
    expect(html).not.toContain("Now that the evidence is in")
    expect(html).not.toContain("Suggestion files")
  })
})
