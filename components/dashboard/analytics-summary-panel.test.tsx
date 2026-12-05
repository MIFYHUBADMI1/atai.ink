import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { emptyProductSummary, type ProductSummary } from "@/lib/analytics/product/summary"
import type { PortfolioAnalyticsSummary } from "@/lib/client/api"

import { AnalyticsSummaryView } from "./analytics-summary-panel"

function activeSummary(): ProductSummary {
  return {
    ...emptyProductSummary(30),
    sessions: 120,
    visitors: 80,
    newVisitors: 60,
    returningVisitors: 20,
    pageViews: 340,
    totalEvents: 900,
    pagesPerSession: 2.8,
    medianPagesPerSession: 2,
    bounceRate: 0.35,
    medianSessionMs: 95_000,
    uniqueConverters: 10,
    conversionRate: 0.125,
    lastEventAt: Date.now() - 60_000,
    topPages: [{ path: "/pricing", views: 120, visitors: 70, exits: 10 }],
    channels: [{ channel: "direct", sessions: 60, visitors: 40 }],
    geo: {
      countries: [{ name: "United States", sessions: 50, visitors: 30 }],
      regions: [],
      cities: [],
    },
    devices: [{ device: "desktop", sessions: 80 }],
    revenue: {
      byCurrency: [{ currency: "USD", totalMinor: 12_000, conversions: 4 }],
      totalMinor: 12_000,
      currency: "USD",
      averageOrderValueMinor: 3_000,
    },
    conversionStats: [{ name: "purchase", count: 4, visitors: 4, revenueMinor: 12_000, currency: "USD" }],
    signals: ["Most visitors reach /pricing."],
  }
}

function data(overrides: Partial<PortfolioAnalyticsSummary> = {}): PortfolioAnalyticsSummary {
  const summary = activeSummary()
  return {
    summary,
    comparison: null,
    byProject: [
      {
        projectId: "project-1",
        current: summary,
        previous: emptyProductSummary(30),
        comparison: null,
      },
    ],
    applications: [
      {
        projectId: "project-1",
        name: "Acme",
        kind: "project",
        href: "/project/project-1/market",
        keysHref: "/project/project-1/runtime/keys",
      },
    ],
    truncated: false,
    sampled: false,
    windowDays: 30,
    projectsWithData: 1,
    ...overrides,
  }
}

describe("AnalyticsSummaryView", () => {
  it("summarises visitors, pages, conversion, revenue and sources", () => {
    const html = renderToStaticMarkup(<AnalyticsSummaryView data={data()} />)

    expect(html).toContain("Visitors")
    expect(html).toContain("Sessions")
    expect(html).toContain("Page views")
    expect(html).toContain("Bounce rate")
    expect(html).toContain("Conversion")
    expect(html).toContain("Median visit")
    expect(html).toContain("Revenue")
    expect(html).toContain("Applications reporting")
    expect(html).toContain(">120<")
    expect(html).toContain(">340<")
    expect(html).toContain("35%")
    expect(html).toContain("13%")
    expect(html).toContain("1m 35s")
    expect(html).toContain("USD 120.00")
    expect(html).toContain("/pricing")
    expect(html).toContain("Direct")
    expect(html).toContain("United States")
    expect(html).toContain("Acme")
    expect(html).toContain("Most visitors reach /pricing.")
  })

  it("does not present an empty portfolio as measured zeroes", () => {
    const html = renderToStaticMarkup(
      <AnalyticsSummaryView
        data={data({
          summary: emptyProductSummary(30),
          applications: [],
          byProject: [],
          projectsWithData: 0,
        })}
      />,
    )

    expect(html).toContain("No applications to measure yet.")
    expect(html).not.toContain("Bounce rate")
    expect(html).not.toContain("0%")
  })

  it("describes a quiet window without inventing metrics", () => {
    const html = renderToStaticMarkup(
      <AnalyticsSummaryView
        data={data({
          summary: emptyProductSummary(30),
          byProject: [],
          projectsWithData: 0,
        })}
      />,
    )

    expect(html).toContain("No visits in the last 30 days.")
    expect(html).not.toContain("Bounce rate")
    expect(html).not.toContain("0%")
  })

  it("marks a sampled read", () => {
    const html = renderToStaticMarkup(<AnalyticsSummaryView data={data({ sampled: true })} />)
    expect(html).toContain("Sampled read")
  })
})
