import { describe, expect, it } from "vitest"

import { buildCustomerInsights } from "./customer-insights"
import { customerInsightsCsv, customerInsightsCsvFilename } from "./customer-insights-csv"

const DAY = 24 * 60 * 60 * 1000
const NOW = Date.UTC(2026, 5, 1, 12)

function row(userId: string, timestamp: number, overrides: Record<string, unknown> = {}) {
  return {
    projectId: "p1",
    event: {
      name: "page_view",
      kind: "page_view" as const,
      path: "/",
      sessionId: `${userId}-1`,
      userId,
      timestamp,
      ...overrides,
    },
  }
}

describe("customer insights CSV", () => {
  it("exports only the selected segment and includes the identity type", () => {
    const insights = buildCustomerInsights(
      [
        row("alice", NOW - 30 * DAY),
        row("alice", NOW - 29 * DAY, { sessionId: "alice-2", name: "create_report", kind: "custom" }),
        row("alice", NOW - 10 * DAY, { sessionId: "alice-3" }),
        row("bob", NOW - 2 * DAY),
      ],
      {
        window: 90,
        windowDays: 90,
        since: NOW - 90 * DAY,
        until: NOW,
        personLimit: 100,
      },
    )

    const csv = customerInsightsCsv(insights, "at_risk")

    expect(csv.split("\n")[0]).toContain("person_id")
    expect(csv).toContain("alice")
    expect(csv).toContain("user_id")
    expect(csv).toContain("slipping")
    expect(csv).not.toContain("bob")
    expect(customerInsightsCsvFilename(insights, "at_risk")).toBe("customer-insights-at_risk-90d.csv")
  })

  it("neutralises a user id that looks like a spreadsheet formula", () => {
    const insights = buildCustomerInsights([row("=HYPERLINK(\"http://evil\")", NOW - 20 * DAY)], {
      window: 30,
      windowDays: 30,
      since: NOW - 30 * DAY,
      until: NOW,
    })

    const csv = customerInsightsCsv(insights, "all")

    expect(csv).toContain("'=HYPERLINK")
    expect(csv).not.toContain("\n=HYPERLINK")
  })
})
