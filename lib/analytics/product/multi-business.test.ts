import { describe, expect, it } from "vitest"

import type { PortfolioApplication, PortfolioProjectAnalytics } from "./portfolio-types"
import { emptyProductSummary, type ProductSummary } from "./summary"
import {
  MAX_COMPARISON_BUSINESSES,
  buildMultiBusinessComparison,
  defaultComparisonProjectIds,
  multiBusinessComparisonCsv,
  parseComparisonProjectIds,
} from "./multi-business"

const NOW = Date.UTC(2026, 11, 6, 12, 0, 0)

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
  lastEventAt?: number
  dailySessions?: number[]
  sampled?: boolean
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
    medianSessionMs: 4_000,
    lastEventAt: input.lastEventAt ?? NOW,
    daily: (input.dailySessions ?? []).map((sessions, index) => ({
      date: `2026-12-${String(index + 1).padStart(2, "0")}`,
      sessions,
      visitors: sessions,
      pageViews: sessions * 2,
      events: sessions * 3,
    })),
    sampled: input.sampled ?? false,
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

function application(projectId: string, name = projectId): PortfolioApplication {
  return {
    projectId,
    name,
    kind: "business",
    href: `/business/${projectId}/analytics`,
    keysHref: `/business/${projectId}/onboarding`,
  }
}

function projectAnalytics(projectId: string, current: ProductSummary): PortfolioProjectAnalytics {
  return { projectId, current, previous: emptyProductSummary(30), comparison: null }
}

describe("buildMultiBusinessComparison", () => {
  it("sorts the selected businesses, ranks them and shares only the selected total", () => {
    const currentByProject = new Map([
      ["p1", summary({ sessions: 10, visitors: 8, pageViews: 20, totalEvents: 25, revenueMinor: 4_000, currency: "USD" })],
      ["p2", summary({ sessions: 30, visitors: 20, pageViews: 60, totalEvents: 70, revenueMinor: 6_000, currency: "USD" })],
    ])
    const previousByProject = new Map([
      ["p1", summary({ sessions: 5, visitors: 4, pageViews: 10, totalEvents: 12 })],
      ["p2", summary({ sessions: 15, visitors: 10, pageViews: 30, totalEvents: 35 })],
    ])

    const comparison = buildMultiBusinessComparison({
      projectIds: ["p1", "p2"],
      current: summary({ sessions: 40, visitors: 24, pageViews: 80, totalEvents: 95, revenueMinor: 10_000, currency: "USD" }),
      previous: summary({ sessions: 20, visitors: 12, pageViews: 40, totalEvents: 47 }),
      currentByProject,
      previousByProject,
      sampled: false,
      since: NOW - 30 * 24 * 60 * 60 * 1000,
      until: NOW,
    })

    expect(comparison.rows.map((row) => [row.projectId, row.rank])).toEqual([
      ["p2", 1],
      ["p1", 2],
    ])
    expect(comparison.rows[0].shares.sessions).toBeCloseTo(0.75)
    expect(comparison.rows[1].shares.sessions).toBeCloseTo(0.25)
    expect(comparison.rows[0].shares.revenue).toBeCloseTo(0.6)
    expect(comparison.rows[1].shares.revenue).toBeCloseTo(0.4)
    expect(comparison.rows[0].comparison.sessions.changePct).toBe(100)
    expect(comparison.totals.sessions).toBe(40)
    expect(comparison.totals.visitors).toBe(24)
    expect(comparison.comparison.sessions.changePct).toBe(100)
    expect(comparison.projectsWithData).toBe(2)
  })

  it("keeps a selected business that has no events in this window", () => {
    const comparison = buildMultiBusinessComparison({
      projectIds: ["busy", "quiet"],
      current: summary({ sessions: 10, totalEvents: 12 }),
      previous: summary({ sessions: 4, totalEvents: 5 }),
      currentByProject: new Map([["busy", summary({ sessions: 10, totalEvents: 12 })]]),
      previousByProject: new Map([["quiet", summary({ sessions: 4, totalEvents: 5 })]]),
      sampled: false,
      since: NOW - 30 * 24 * 60 * 60 * 1000,
      until: NOW,
    })

    const quiet = comparison.rows.find((row) => row.projectId === "quiet")
    expect(quiet?.current.sessions).toBe(0)
    expect(quiet?.previous.sessions).toBe(4)
    expect(quiet?.comparison.sessions.changePct).toBe(-100)
    expect(comparison.projectsWithData).toBe(1)
  })

  it("does not invent a revenue share across currencies", () => {
    const comparison = buildMultiBusinessComparison({
      projectIds: ["usd", "eur"],
      current: summary({ sessions: 20, totalEvents: 24 }),
      previous: summary({ sessions: 10, totalEvents: 12 }),
      currentByProject: new Map([
        ["usd", summary({ sessions: 10, totalEvents: 12, revenueMinor: 1_000, currency: "USD" })],
        ["eur", summary({ sessions: 10, totalEvents: 12, revenueMinor: 1_000, currency: "EUR" })],
      ]),
      previousByProject: new Map(),
      sampled: false,
      since: NOW - 30 * 24 * 60 * 60 * 1000,
      until: NOW,
    })

    expect(comparison.totals.revenueMinor).toBeNull()
    expect(comparison.rows.every((row) => row.shares.revenue === null)).toBe(true)
  })

  it("marks a sampled read and keeps the per-row trend", () => {
    const comparison = buildMultiBusinessComparison({
      projectIds: ["p1"],
      current: summary({ sessions: 10, totalEvents: 12 }),
      previous: summary({ sessions: 10, totalEvents: 12 }),
      currentByProject: new Map([
        ["p1", summary({ sessions: 10, totalEvents: 12, dailySessions: [1, 2, 3], sampled: true })],
      ]),
      previousByProject: new Map(),
      sampled: true,
      since: NOW - 30 * 24 * 60 * 60 * 1000,
      until: NOW,
    })

    expect(comparison.sampled).toBe(true)
    expect(comparison.rows[0].current.sampled).toBe(true)
    expect(comparison.rows[0].current.dailySessions).toEqual([1, 2, 3])
  })
})

describe("comparison selection", () => {
  it("keeps allowed ids in order and drops duplicates and strangers", () => {
    expect(
      parseComparisonProjectIds(" p2, stranger,p1,p2, ,p3 ", ["p1", "p2", "p3"]),
    ).toEqual(["p2", "p1", "p3"])
  })

  it("defaults to the three busiest applications, then by name", () => {
    const applications = [application("p1", "Alpha"), application("p2", "Beta"), application("p3", "Gamma"), application("p4", "Delta")]
    const byProject = [
      projectAnalytics("p1", summary({ sessions: 5 })),
      projectAnalytics("p2", summary({ sessions: 30 })),
      projectAnalytics("p3", summary({ sessions: 5 })),
      projectAnalytics("p4", summary({ sessions: 10 })),
    ]

    expect(defaultComparisonProjectIds(applications, byProject)).toEqual(["p2", "p4", "p1"])
  })

  it("never defaults to more than the comparison cap", () => {
    const applications = Array.from({ length: MAX_COMPARISON_BUSINESSES + 2 }, (_, index) =>
      application(`p${index}`, `App ${index}`),
    )
    expect(defaultComparisonProjectIds(applications, [], 99)).toHaveLength(MAX_COMPARISON_BUSINESSES)
  })
})

describe("multiBusinessComparisonCsv", () => {
  it("exports the aggregate first, then exactly the compared businesses", () => {
    const comparison = buildMultiBusinessComparison({
      projectIds: ["p1", "p2"],
      current: summary({ sessions: 15, visitors: 10, totalEvents: 20, revenueMinor: 2_500, currency: "USD" }),
      previous: summary({ sessions: 10, visitors: 8, totalEvents: 14 }),
      currentByProject: new Map([
        ["p1", summary({ sessions: 10, visitors: 8, totalEvents: 12, revenueMinor: 2_000, currency: "USD" })],
        ["p2", summary({ sessions: 5, visitors: 2, totalEvents: 8, revenueMinor: 500, currency: "USD" })],
      ]),
      previousByProject: new Map([
        ["p1", summary({ sessions: 5, visitors: 4, totalEvents: 6 })],
      ]),
      sampled: false,
      since: NOW - 30 * 24 * 60 * 60 * 1000,
      until: NOW,
    })

    const csv = multiBusinessComparisonCsv(comparison, [
      application("p1", "Study"),
      application("p2", "Shop, Inc."),
    ])
    const lines = csv.trim().split("\n")

    expect(lines[0]).toContain("business,type,project_id,visits")
    expect(lines[1]).toContain("Selected businesses,portfolio,,15")
    expect(lines[2]).toContain("Study,business,p1,10")
    expect(lines[3]).toContain('"Shop, Inc.",business,p2,5')
    expect(csv).not.toContain("not-selected")
  })
})
