import type { ComponentProps } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { buildMultiBusinessComparison } from "@/lib/analytics/product/multi-business"
import type { MultiBusinessComparison, PortfolioApplication } from "@/lib/analytics/product/portfolio-types"
import { emptyProductSummary, type ProductSummary } from "@/lib/analytics/product/summary"

import {
  MultiBusinessComparisonLocked,
  MultiBusinessComparisonView,
} from "./multi-business-comparison-view"

const applications: PortfolioApplication[] = [
  {
    projectId: "p1",
    name: "Study",
    kind: "business",
    href: "/business/biz_1/analytics",
    keysHref: "/business/biz_1/onboarding",
  },
  {
    projectId: "p2",
    name: "Shop",
    kind: "project",
    href: "/project/p2/market",
    keysHref: "/project/p2/runtime/keys",
  },
]

function summary(input: {
  sessions?: number
  visitors?: number
  pageViews?: number
  totalEvents?: number
  conversions?: number
  conversionRate?: number
  bounceRate?: number
  revenueMinor?: number
  currency?: string
} = {}): ProductSummary {
  const base = emptyProductSummary(30)
  const revenueMinor = input.revenueMinor
  const currency = input.currency
  return {
    ...base,
    sessions: input.sessions ?? 0,
    visitors: input.visitors ?? 0,
    pageViews: input.pageViews ?? 0,
    totalEvents: input.totalEvents ?? 0,
    uniqueConverters: input.conversions ?? 0,
    conversionRate: input.conversionRate ?? 0,
    bounceRate: input.bounceRate ?? 0,
    daily: Array.from({ length: 14 }, (_, index) => ({
      date: `2026-11-${String(index + 1).padStart(2, "0")}`,
      sessions: index + 1,
      visitors: index + 1,
      pageViews: (index + 1) * 2,
      events: (index + 1) * 3,
    })),
    revenue:
      revenueMinor !== undefined && currency
        ? {
            totalMinor: revenueMinor,
            currency,
            byCurrency: [{ currency, totalMinor: revenueMinor, conversions: input.conversions ?? 0 }],
          }
        : base.revenue,
  }
}

function comparison(input?: {
  p1?: ProductSummary
  p2?: ProductSummary
  totals?: ProductSummary
  previous?: ProductSummary
  previousByProject?: Map<string, ProductSummary>
}): MultiBusinessComparison {
  return buildMultiBusinessComparison({
    projectIds: ["p1", "p2"],
    current: input?.totals ?? summary({ sessions: 15, visitors: 10, totalEvents: 20, revenueMinor: 5_000, currency: "USD" }),
    previous: input?.previous ?? summary({ sessions: 8, visitors: 6, totalEvents: 10 }),
    currentByProject: new Map([
      ["p1", input?.p1 ?? summary({ sessions: 10, visitors: 7, totalEvents: 14, conversions: 2, conversionRate: 0.2, bounceRate: 0.3, revenueMinor: 4_000, currency: "USD" })],
      ["p2", input?.p2 ?? summary({ sessions: 5, visitors: 3, totalEvents: 6, conversions: 2, conversionRate: 0.4, bounceRate: 0.5, revenueMinor: 1_000, currency: "USD" })],
    ]),
    previousByProject:
      input?.previousByProject ??
      new Map([
        ["p1", summary({ sessions: 5, visitors: 4, totalEvents: 6 })],
        ["p2", summary({ sessions: 5, visitors: 4, totalEvents: 6 })],
      ]),
    sampled: false,
    since: 0,
    until: 1,
  })
}

function renderView(overrides: Partial<ComponentProps<typeof MultiBusinessComparisonView>> = {}) {
  return renderToStaticMarkup(
    <MultiBusinessComparisonView
      applications={applications}
      selectedIds={["p1", "p2"]}
      data={comparison()}
      windowDays={30}
      loading={false}
      error={null}
      notice={null}
      exportHref="/api/analytics/compare?projectIds=p1%2Cp2&windowDays=30&format=csv"
      onToggle={() => undefined}
      onRefresh={() => undefined}
      {...overrides}
    />,
  )
}

describe("MultiBusinessComparisonView", () => {
  it("shows the Scale gate when the plan does not include the capability", () => {
    const html = renderToStaticMarkup(
      <MultiBusinessComparisonLocked message="Multi-business analytics requires Scale or higher." />,
    )

    expect(html).toContain("Compare businesses")
    expect(html).toContain("Scale")
    expect(html).toContain("Multi-business analytics requires Scale or higher.")
    expect(html).toContain('href="/pricing"')
    expect(html).toContain('href="/settings/billing"')
  })

  it("asks for a second application instead of pretending one can be compared", () => {
    const html = renderView({
      applications: [applications[0]],
      selectedIds: ["p1"],
      data: null,
    })

    expect(html).toContain("Two applications are needed to compare")
    expect(html).toContain("Build an application")
    expect(html).toContain("Connect a business")
  })

  it("renders the selected totals, shares, signals, table and export link", () => {
    const html = renderView()

    expect(html).toContain("Compare businesses")
    expect(html).toContain("Selected visits")
    expect(html).toContain("15")
    expect(html).toContain("Share of selected visits")
    expect(html).toContain("Most visits")
    expect(html).toContain("Best conversion")
    expect(html).toContain("Biggest change")
    expect(html).toContain("Revenue leader")
    expect(html).toContain("Study")
    expect(html).toContain("Shop")
    expect(html).toContain("vs previous")
    expect(html).toContain("14-day trend")
    expect(html).toContain("Export comparison")
    expect(html).toContain('href="/api/analytics/compare?projectIds=p1%2Cp2&amp;windowDays=30&amp;format=csv"')
    expect(html).toContain('href="/business/biz_1/analytics"')
    expect(html).toContain('href="/project/p2/market"')
  })

  it("says revenue is not totalled across currencies", () => {
    const html = renderView({
      data: comparison({
        p1: summary({ sessions: 10, totalEvents: 12, revenueMinor: 4_000, currency: "USD" }),
        p2: summary({ sessions: 5, totalEvents: 6, revenueMinor: 1_000, currency: "EUR" }),
        totals: {
          ...summary({ sessions: 15, totalEvents: 20 }),
          revenue: {
            byCurrency: [
              { currency: "USD", totalMinor: 4_000, conversions: 1 },
              { currency: "EUR", totalMinor: 1_000, conversions: 1 },
            ],
          },
        },
      }),
    })

    expect(html).toContain("Mixed")
    expect(html).toContain("Revenue is shown per business")
    expect(html).toContain("different currencies")
  })

  it("keeps a quiet comparison honest and offers the setup route", () => {
    const html = renderView({
      data: comparison({
        p1: summary(),
        p2: summary(),
        totals: summary(),
        previous: summary(),
        previousByProject: new Map(),
      }),
    })

    expect(html).toContain("No visits were recorded by these businesses in this window.")
    expect(html).toContain("Not enough recorded activity to name a leader yet.")
    expect(html).toContain("Set up")
    expect(html).toContain('href="/business/biz_1/onboarding"')
    expect(html).toContain('href="/project/p2/runtime/keys"')
  })

  it("shows a loading skeleton while the first comparison request is in flight", () => {
    const html = renderView({ data: null, loading: true })

    expect(html).toContain('aria-busy="true"')
    expect(html).toContain("Loading comparison")
  })

  it("shows a retry action when the comparison request failed", () => {
    const html = renderView({ data: null, loading: false, error: "Request failed." })

    expect(html).toContain("Could not compare these businesses")
    expect(html).toContain("Request failed.")
    expect(html).toContain("Try again")
  })

  it("asks for at least two selected businesses", () => {
    const html = renderView({ selectedIds: ["p1"], data: null })

    expect(html).toContain("Choose at least 2 businesses above to see the comparison.")
  })
})
