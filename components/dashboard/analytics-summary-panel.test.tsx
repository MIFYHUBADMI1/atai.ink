import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

vi.mock("@/lib/client/api", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  usePortfolioAnalytics: () => ({
    analytics: null,
    error: Object.assign(new Error("Business intelligence requires Premium Starter or higher."), {
      status: 402,
      code: "BI_UNAVAILABLE",
    }),
    isLoading: false,
    isValidating: false,
    refresh: () => {},
  }),
}))

import { emptyProductSummary, type ProductSummary } from "@/lib/analytics/product/summary"
import type { PortfolioAnalyticsSummary } from "@/lib/client/api"

import { AnalyticsSummaryPanel, AnalyticsSummaryView } from "./analytics-summary-panel"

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

describe("AnalyticsSummaryPanel", () => {
  it("shows the sealed analytics cover instead of an error when the plan denies BI", () => {
    const html = renderToStaticMarkup(<AnalyticsSummaryPanel />)
    expect(html).toContain("Analytics")
    expect(html).toContain("Premium Starter")
    expect(html).toContain("Unlock with Premium Starter")
    expect(html).not.toContain("We couldn't load your analytics summary.")
  })
})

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

  it("abbreviates large dashboard figures instead of printing every digit", () => {
    const html = renderToStaticMarkup(
      <AnalyticsSummaryView
        data={data({
          summary: {
            ...activeSummary(),
            sessions: 3_796_000,
            visitors: 3_796_000,
            newVisitors: 3_000_000,
            pageViews: 6_630_000,
            totalEvents: 21_008_000,
            channels: [{ channel: "direct", sessions: 780_000, visitors: 700_000 }],
            devices: [{ device: "desktop", sessions: 2_080_000 }],
            journeys: [{ steps: ["/", "/plans"], sessions: 754_000 }],
            conversions: [{ name: "purchase", count: 572_000 }],
            geo: {
              countries: [{ name: "US", sessions: 1_222_000, visitors: 1_222_000 }],
              regions: [],
              cities: [],
            },
          },
        })}
      />,
    )

    expect(html).toContain("3.8M+")
    expect(html).toContain("6.63M+")
    expect(html).toContain("780K+")
    expect(html).toContain("1.22M+")
    expect(html).not.toContain("3,796,000")
    expect(html).not.toContain("6,630,000")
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
