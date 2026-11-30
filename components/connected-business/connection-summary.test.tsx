import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { ConnectionSummary } from "./connection-summary"

const connection = {
  status: "verified" as const,
  label: "Connected",
  firstSeenAt: 1_764_400_000_000,
  lastSeenAt: 1_764_400_000_000,
  guideIssuedAt: 1_764_300_000_000,
  keyPrefix: "atai_live_",
}

describe("ConnectionSummary", () => {
  it("keeps the completed setup out of the overview and links to its page", () => {
    const html = renderToStaticMarkup(
      <ConnectionSummary
        businessId="biz_1"
        connection={connection}
        hostname="study.atai.ink"
        domainVerified
      />,
    )

    expect(html).toContain("Connection details")
    expect(html).toContain("/business/biz_1/connection")
    expect(html).toContain("Connected")
    expect(html).toContain("study.atai.ink")
  })
})
