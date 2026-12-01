import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { BusinessSummaryHeader } from "./business-summary-header"

describe("BusinessSummaryHeader", () => {
  it("is the one place the business facts and the way out are stated", () => {
    const html = renderToStaticMarkup(
      <BusinessSummaryHeader
        title="atai"
        description="All three steps are done."
        hostname="study.atai.ink"
        domainVerified
        connected
        lastSeenAt={1_764_400_000_000}
        keyIssuedAt={1_764_300_000_000}
        pagesRead={4}
        objectives={["Acquire more customers", "Improve customer retention"]}
        firstReadHref="/business/biz_1/seo-conversion-audit"
        connectionHref="/business/biz_1/connection"
        askHref="/cofounder?scope=business&scopeId=biz_1"
      />,
    )

    expect(html).toContain("study.atai.ink")
    expect(html).toContain("Domain proved")
    expect(html).toContain("Connected")
    expect(html).toContain("4 pages read")
    expect(html).toContain("Acquire more customers")
    expect(html).toContain("Your first read is ready")
    expect(html).toContain("/business/biz_1/seo-conversion-audit")
    expect(html).toContain("Connection details")
    expect(html).toContain("/business/biz_1/connection")
    expect(html).toContain("Ask your co-founder")
    expect(html).toContain("scope=business&amp;scopeId=biz_1")
    expect(html).not.toContain("/pricing")
  })
})
