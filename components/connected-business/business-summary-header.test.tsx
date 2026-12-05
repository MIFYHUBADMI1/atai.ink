import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { BusinessSummaryHeader } from "./business-summary-header"

describe("BusinessSummaryHeader", () => {
  it("is the page-level header and never repeats the shell's business identity", () => {
    const html = renderToStaticMarkup(
      <BusinessSummaryHeader
        title="Overview"
        description="All three steps are done."
        hostname="study.example.com"
        domainVerified
        connected
        objectives={["Acquire more customers", "Improve customer retention"]}
        firstReadHref="/business/biz_1/seo-conversion-audit"
        connectionHref="/business/biz_1/connection"
      />,
    )

    expect(html).toContain("<h1")
    expect(html).toContain("Overview")
    expect(html).toContain("study.example.com")
    expect(html).toContain("Domain proved")
    expect(html).toContain("Connected")
    expect(html).toContain("Acquire more customers")
    expect(html).toContain("Your first read is ready")
    expect(html).toContain("/business/biz_1/seo-conversion-audit")
    expect(html).toContain("Connection details")
    expect(html).toContain("/business/biz_1/connection")
    expect(html).not.toContain("/pricing")

    // The rail and the top bar own the business name and logo.
    expect(html).not.toContain("atai")
    expect(html).not.toContain("<img")
  })

  it("marks an unproved domain and a missing handshake honestly", () => {
    const html = renderToStaticMarkup(
      <BusinessSummaryHeader title="Overview" domainVerified={false} connected={false} />,
    )

    expect(html).toContain("Domain not proved")
    expect(html).toContain("Not connected")
  })
})
