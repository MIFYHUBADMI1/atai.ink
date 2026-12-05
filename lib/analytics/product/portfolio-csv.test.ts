import { describe, expect, it } from "vitest"

import { portfolioAnalyticsCsv } from "./portfolio-csv"
import type { PortfolioProjectAnalytics } from "./portfolio-types"
import { emptyProductSummary } from "./summary"

function summary(overrides: Partial<ReturnType<typeof emptyProductSummary>> = {}) {
  return { ...emptyProductSummary(30), ...overrides }
}

function project(projectId: string, current: ReturnType<typeof summary>): PortfolioProjectAnalytics {
  return {
    projectId,
    current,
    previous: emptyProductSummary(30),
    comparison: null,
  }
}

describe("portfolioAnalyticsCsv", () => {
  it("writes the aggregate first and one row per application, sorted by visits", () => {
    const csv = portfolioAnalyticsCsv(
      {
        windowDays: 30,
        summary: summary({ sessions: 15, visitors: 10, pageViews: 40, totalEvents: 60 }),
        byProject: [
          project("p_small", summary({ sessions: 5, visitors: 4, pageViews: 12, totalEvents: 20 })),
          project("p_big", summary({ sessions: 10, visitors: 7, pageViews: 28, totalEvents: 40 })),
        ],
      },
      [
        { projectId: "p_small", name: "Small app", kind: "project" },
        { projectId: "p_big", name: "Big app", kind: "business" },
      ],
    )

    const lines = csv.trim().split("\n")
    expect(lines[0]).toContain("application,type,project_id,sessions")
    expect(lines[1]).toContain("All applications,portfolio,,15,10,40,60")
    expect(lines[2]).toContain("Big app,business,p_big,10")
    expect(lines[3]).toContain("Small app,project,p_small,5")
  })

  it("keeps an application with no events as a zero row instead of dropping it", () => {
    const csv = portfolioAnalyticsCsv(
      {
        windowDays: 30,
        summary: summary({ sessions: 3 }),
        byProject: [project("p_live", summary({ sessions: 3 }))],
      },
      [
        { projectId: "p_live", name: "Live app", kind: "project" },
        { projectId: "p_quiet", name: "Quiet app", kind: "business" },
      ],
    )

    const quiet = csv.split("\n").find((line) => line.startsWith("Quiet app"))
    expect(quiet).toBeDefined()
    expect(quiet).toContain("Quiet app,business,p_quiet,0,0,0,0")
    expect(quiet).toContain(",no")
  })

  it("marks a missing row as sampled when the portfolio read was capped", () => {
    const csv = portfolioAnalyticsCsv(
      {
        windowDays: 30,
        summary: summary({ sessions: 3, sampled: true }),
        byProject: [project("p_live", summary({ sessions: 3 }))],
      },
      [
        { projectId: "p_live", name: "Live app", kind: "project" },
        { projectId: "p_quiet", name: "Quiet app", kind: "business" },
      ],
    )

    const quiet = csv.split("\n").find((line) => line.startsWith("Quiet app"))
    expect(quiet).toBeDefined()
    expect(quiet).toContain(",yes")
  })

  it("quotes names with commas or quotes and defuses spreadsheet formulas", () => {
    const csv = portfolioAnalyticsCsv(
      {
        windowDays: 30,
        summary: summary({ sessions: 1 }),
        byProject: [project("p_1", summary({ sessions: 1 }))],
      },
      [{ projectId: "p_1", name: '=HYPERLINK("x"), "quoted"', kind: "project" }],
    )

    expect(csv).toContain("'=HYPERLINK")
    expect(csv).toContain('""quoted""')
    expect(csv).toContain('"\'=HYPERLINK(""x""), ""quoted"""')
  })

  it("reports revenue in the currency it was measured in, never a mixed sum", () => {
    const csv = portfolioAnalyticsCsv(
      {
        windowDays: 30,
        summary: summary({
          sessions: 2,
          revenue: {
            byCurrency: [
              { currency: "USD", totalMinor: 1200, conversions: 1 },
              { currency: "EUR", totalMinor: 900, conversions: 1 },
            ],
          },
        }),
        byProject: [],
      },
      [],
    )

    expect(csv).toContain("1200 USD|900 EUR")
  })
})
