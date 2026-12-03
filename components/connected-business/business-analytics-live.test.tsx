import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { emptyProductSummary } from "@/lib/analytics/product/summary"

import { BusinessAnalyticsLive } from "./business-analytics-live"

function render(summary = emptyProductSummary(30), initialPromotion = false) {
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
      initialPromotion={initialPromotion}
      promotionAvailable={initialPromotion}
      keysHref="/business/biz_1/settings"
      exportHref="/api/businesses/biz_1/analytics?format=csv"
      businessName="Acme"
      businessId="biz_1"
      windows={[
        { days: 7, href: "/business/biz_1/analytics?windowDays=7" },
        { days: 30, href: "/business/biz_1/analytics?windowDays=30" },
        { days: 90, href: "/business/biz_1/analytics?windowDays=90" },
      ]}
    />,
  )
}

describe("BusinessAnalyticsLive", () => {
  it("shows a live control bar and keeps the analytics view underneath", () => {
    const html = render()

    expect(html).toContain("Live · every 15s")
    expect(html).toContain("Refresh now")
    expect(html).toContain("Pause live")
    expect(html).toContain("No visits recorded yet")
  })

  it("animates the report block so a window change reads as a redraw", () => {
    expect(render()).toContain("animate-analytics-window")
  })

  it("keeps the console detail out of the rendered page", () => {
    expect(render()).not.toContain("[Atai analytics] data received")
  })

  it("renders the window switcher as links and marks the active window", () => {
    const html = render()

    expect(html).toContain('href="/business/biz_1/analytics?windowDays=7"')
    expect(html).toContain('href="/business/biz_1/analytics?windowDays=30"')
    expect(html).toContain('href="/business/biz_1/analytics?windowDays=90"')
    expect(html).toContain('aria-current="page"')
  })

  it("never introduces a project-surface link", () => {
    expect(render()).not.toContain('href="/project/')
  })

  it("wraps the viewport in the promotion glow only while promotion impact is on", () => {
    const on = render(undefined, true)
    expect(on).toContain("data-promotion-glow")
    expect(on).toContain("promotion-glow--visible")
    expect(on).toContain("pointer-events-none")

    expect(render()).not.toContain("data-promotion-glow")
  })
})
