import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { summariseProduct, type ProductEvent } from "@/lib/analytics/product/summary"
import { ProductAnalyticsPanel } from "./product-analytics"

const NOW = Date.UTC(2026, 10, 20, 12, 0, 0)
const SINCE = NOW - 7 * 24 * 60 * 60 * 1000

function measuredSummary() {
  const events: ProductEvent[] = [
    { kind: "page_view", name: "page_view", path: "/", sessionId: "s1", visitorId: "v1", timestamp: NOW - 2000 },
    { kind: "page_view", name: "page_view", path: "/checkout", sessionId: "s1", visitorId: "v1", timestamp: NOW - 1000 },
    {
      kind: "click",
      name: "click",
      path: "/checkout",
      sessionId: "s1",
      visitorId: "v1",
      timestamp: NOW - 900,
      element: { role: "button", label: "Pay now" },
    },
  ]
  return summariseProduct(events, { windowDays: 7, since: SINCE })
}

describe("ProductAnalyticsPanel", () => {
  it("shows how to install the collector when there is nothing measured yet", () => {
    const html = renderToStaticMarkup(
      <ProductAnalyticsPanel
        summary={summariseProduct([], { windowDays: 7, since: SINCE })}
        keysHref="/business/b1/settings"
      />,
    )

    expect(html).toContain("No visits recorded yet")
    expect(html).toContain('href="/business/b1/settings"')
    // A wall of zeroes is not an empty state.
    expect(html).not.toContain("Leave after one page")
  })

  it("renders the measured numbers, the advice and the pages people stop on", () => {
    const html = renderToStaticMarkup(<ProductAnalyticsPanel summary={measuredSummary()} />)

    expect(html).toContain("What visitors do")
    expect(html).toContain("Visitors")
    expect(html).toContain("Page views")
    expect(html).toContain("/checkout")
    expect(html).toContain("Pay now")
    expect(html).toContain("What this means")
  })

  it("shows time on the app, direct traffic, conversions and custom events", () => {
    const events: ProductEvent[] = [
      {
        kind: "page_view",
        name: "page_view",
        path: "/",
        sessionId: "s1",
        visitorId: "v1",
        referrerHost: "linkedin.com",
        timestamp: NOW - 30_000,
      },
      { kind: "page_leave", name: "page_leave", path: "/", sessionId: "s1", visitorId: "v1", durationMs: 30_000, timestamp: NOW - 1_000 },
      { kind: "page_view", name: "page_view", path: "/pricing", sessionId: "s2", visitorId: "v2", timestamp: NOW - 500 },
      { kind: "conversion", name: "signup", sessionId: "s1", visitorId: "v1", timestamp: NOW - 400 },
      { kind: "custom", name: "opened_pricing", sessionId: "s2", visitorId: "v2", timestamp: NOW - 300 },
    ]
    const summary = summariseProduct(events, { windowDays: 7, since: SINCE })
    const html = renderToStaticMarkup(<ProductAnalyticsPanel summary={summary} />)

    expect(html).toContain("Median visit")
    expect(html).toContain("30s")
    expect(html).toContain("direct · 1")
    expect(html).toContain("linkedin.com · 1")
    expect(html).toContain("Events &amp; conversions")
    expect(html).toContain("signup · 1 conversion")
    expect(html).toContain("opened_pricing · 1")
  })

  it("shows attribution, geography, revenue, engagement and the CSV export", () => {
    const events: ProductEvent[] = [
      {
        kind: "page_view",
        name: "page_view",
        path: "/",
        sessionId: "s1",
        visitorId: "v1",
        channel: "paid",
        referrerHost: "google.com",
        referrer: "https://google.com/search?q=atai",
        utm: { source: "google", medium: "cpc", campaign: "spring" },
        geo: { country: "GB", region: "England", city: "London" },
        scrollDepth: 90,
        timestamp: NOW - 5_000,
      },
      {
        kind: "conversion",
        name: "purchase",
        path: "/thanks",
        sessionId: "s1",
        visitorId: "v1",
        revenueMinor: 4900,
        currency: "USD",
        timestamp: NOW - 1_000,
      },
      { kind: "custom", name: "form_start", path: "/", sessionId: "s1", visitorId: "v1", form: { id: "checkout", status: "start" }, timestamp: NOW - 4_000 },
      { kind: "custom", name: "form_submit", path: "/", sessionId: "s1", visitorId: "v1", form: { id: "checkout", status: "submit" }, timestamp: NOW - 3_000 },
    ]
    const summary = summariseProduct(events, { windowDays: 7, since: SINCE })
    const html = renderToStaticMarkup(
      <ProductAnalyticsPanel summary={summary} exportHref="/api/projects/p1/analytics?format=csv" />,
    )

    expect(html).toContain("Channels")
    expect(html).toContain("paid · 1")
    expect(html).toContain("google / cpc / spring")
    expect(html).toContain("Where they are")
    expect(html).toContain("GB · 1")
    expect(html).toContain("Revenue")
    expect(html).toContain("49.00 USD")
    expect(html).toContain("Forms finished")
    expect(html).toContain('href="/api/projects/p1/analytics?format=csv"')
    expect(html).toContain("Export CSV")
  })

  it("says so when the read was capped, rather than presenting a floor as exact", () => {
    const summary = { ...measuredSummary(), sampled: true }
    const html = renderToStaticMarkup(<ProductAnalyticsPanel summary={summary} />)
    expect(html).toContain("sampled")
  })
})
