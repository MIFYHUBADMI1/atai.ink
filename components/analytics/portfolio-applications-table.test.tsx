import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { emptyProductSummary } from "@/lib/analytics/product/summary"

import { PortfolioApplicationsTable } from "./portfolio-applications-table"

const summary = {
  ...emptyProductSummary(30),
  sessions: 10,
  visitors: 7,
  pageViews: 24,
  totalEvents: 36,
  conversionRate: 0.2,
  revenue: { totalMinor: 4500, currency: "USD", byCurrency: [{ currency: "USD", totalMinor: 4500, conversions: 2 }] },
  lastEventAt: Date.UTC(2026, 0, 1),
}

const live = {
  projectId: "anchor_1",
  current: summary,
  previous: emptyProductSummary(30),
  comparison: null,
}

describe("PortfolioApplicationsTable", () => {
  it("lists every application, links each to its own analytics, and keeps a quiet app visible", () => {
    const html = renderToStaticMarkup(
      <PortfolioApplicationsTable
        applications={[
          {
            projectId: "anchor_1",
            name: "Study",
            kind: "business",
            href: "/business/biz_1/analytics",
            keysHref: "/business/biz_1/onboarding",
          },
          {
            projectId: "proj_quiet",
            name: "Quiet app",
            kind: "project",
            href: "/project/proj_quiet/market",
            keysHref: "/project/proj_quiet/runtime/keys",
          },
        ]}
        byProject={[live]}
        summary={summary}
        windowDays={30}
      />,
    )

    expect(html).toContain("Every application")
    expect(html).toContain("All applications")
    expect(html).toContain("Study")
    expect(html).toContain('href="/business/biz_1/analytics"')
    expect(html).toContain("Connected business")
    expect(html).toContain("Quiet app")
    expect(html).toContain("Atai-built app")
    expect(html).toContain("Not reporting yet")
    expect(html).toContain('href="/project/proj_quiet/runtime/keys"')
    expect(html).toContain("45.00 USD")
  })

  it("says a missing row is outside the sample, not that the application never reported", () => {
    const html = renderToStaticMarkup(
      <PortfolioApplicationsTable
        applications={[
          {
            projectId: "proj_quiet",
            name: "Quiet app",
            kind: "project",
            href: "/project/proj_quiet/market",
            keysHref: "/project/proj_quiet/runtime/keys",
          },
        ]}
        byProject={[]}
        summary={summary}
        sampled
        windowDays={30}
      />,
    )

    expect(html).toContain("Not in this sample")
    expect(html).toContain("Open")
    expect(html).not.toContain("Not reporting yet")
    expect(html).not.toContain("Set up")
    expect(html).toContain("sampled")
  })

  it("does not pretend an application with no events has a conversion rate", () => {
    const html = renderToStaticMarkup(
      <PortfolioApplicationsTable
        applications={[
          {
            projectId: "proj_quiet",
            name: "Quiet app",
            kind: "project",
            href: "/project/proj_quiet/market",
            keysHref: "/project/proj_quiet/runtime/keys",
          },
        ]}
        byProject={[]}
        summary={emptyProductSummary(30)}
        windowDays={30}
      />,
    )

    expect(html).toContain("Quiet app")
    expect(html).toContain("Not reporting yet")
    expect(html).toContain("Set up")
    expect(html).not.toContain("100%")
  })
})
