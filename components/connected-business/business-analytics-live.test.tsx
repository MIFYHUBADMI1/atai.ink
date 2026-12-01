import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { emptyProductSummary } from "@/lib/analytics/product/summary"

import { BusinessAnalyticsLive } from "./business-analytics-live"

function render(summary = emptyProductSummary(30)) {
  return renderToStaticMarkup(
    <BusinessAnalyticsLive
      initial={{
        summary,
        comparison: null,
        funnel: { steps: [], overallConversionRate: 0, scope: "session", sampled: false },
        retention: { unit: "week", periods: 6, cohorts: [], sampled: false },
        timeline: [],
      }}
      endpoint="/api/businesses/biz_1/analytics?windowDays=30&compare=1"
      keysHref="/business/biz_1/settings"
      exportHref="/api/businesses/biz_1/analytics?format=csv"
    />,
  )
}

describe("BusinessAnalyticsLive", () => {
  it("shows a live control bar and keeps the analytics view underneath", () => {
    const html = render()

    expect(html).toContain("Live")
    expect(html).toContain("Refresh now")
    expect(html).toContain("Pause live")
    expect(html).toContain("[Atai analytics] data received")
    expect(html).toContain("No visits recorded yet")
  })

  it("never introduces a project-surface link", () => {
    expect(render()).not.toContain('href="/project/')
  })
})
