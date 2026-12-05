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
    lastEventAt: Date.now() - 60_000,
    topPages: [{ path: "/pricing", views: 120, visitors: 70, exits: 10 }],
    channels: [{ channel: "direct", sessions: 60, visitors: 40 }],
    geo: {
      countries: [{ name: "US", sessions: 50, visitors: 30 }],
      regions: [],
      cities: [],
    },
    devices: [{ device: "desktop", sessions: 80 }],
    journeys: [{ steps: ["/", "/pricing"], sessions: 12 }],
    conversions: [{ name: "purchase", count: 4 }],
    customEvents: [{ name: "signup", count: 7 }],
  }
}

function data(overrides: Partial<PortfolioAnalyticsSummary> = {}): PortfolioAnalyticsSummary {
  const summary = activeSummary()
  return {
    summary,
    comparison: null,
    byProject: [],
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
  it("shows a first-glance summary with the three requested sections", () => {
    const html = renderToStaticMarkup(<AnalyticsSummaryView data={data()} />)

    expect(html).toContain("Visitors")
    expect(html).toContain("Sessions")
    expect(html).toContain("Page views")
    expect(html).toContain("Bounce rate")
    expect(html).toContain(">120<")
    expect(html).toContain(">340<")
    expect(html).toContain("35%")

    expect(html).toContain("Where visits come from")
    expect(html).toContain("Sessions grouped by channel, referrer or device")
    expect(html).toContain("Audience and paths")
    expect(html).toContain("Where visits happen, the routes they take, and the events the app records.")
    expect(html).toContain("Where they are")

    expect(html).toContain("Direct")
    expect(html).toContain("Desktop")
    expect(html).toContain("A usual path")
    expect(html).toContain("purchase")
    expect(html).toContain("United States")
  })

  it("uses a polished empty state when there is nothing to measure", () => {
    const html = renderToStaticMarkup(
      <AnalyticsSummaryView
        data={data({
          summary: emptyProductSummary(30),
          applications: [],
          projectsWithData: 0,
        })}
      />,
    )

    expect(html).toContain("Your analytics story starts with the first visit.")
    expect(html).toContain("Build an application")
    expect(html).toContain("Connect a business")
    expect(html).not.toContain("Bounce rate")
    expect(html).not.toContain("0%")
  })

  it("describes a quiet window without inventing metrics", () => {
    const html = renderToStaticMarkup(
      <AnalyticsSummaryView
        data={data({
          summary: emptyProductSummary(30),
          projectsWithData: 0,
        })}
      />,
    )

    expect(html).toContain("A quiet window, for now.")
    expect(html).toContain("recorded no visits in the last 30 days")
    expect(html).not.toContain("Bounce rate")
    expect(html).not.toContain("0%")
  })

  it("marks a sampled read", () => {
    const html = renderToStaticMarkup(<AnalyticsSummaryView data={data({ sampled: true })} />)
    expect(html).toContain("Sampled read")
  })
})
