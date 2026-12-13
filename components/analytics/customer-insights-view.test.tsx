import { describe, expect, it, vi } from "vitest"
import { renderToStaticMarkup } from "react-dom/server"

import { buildCustomerInsights } from "@/lib/analytics/product/customer-insights"
import { CustomerInsightsLocked, CustomerInsightsView } from "./customer-insights-view"

const DAY = 24 * 60 * 60 * 1000
const NOW = Date.UTC(2026, 5, 1, 12)

function event(userId: string, timestamp: number, overrides: Record<string, unknown> = {}) {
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

function fixture() {
  const rows = []
  for (let i = 0; i < 6; i += 1) {
    const userId = `champion-${i}`
    rows.push(event(userId, NOW - 60 * DAY, { name: "signup", kind: "custom" }))
    rows.push(event(userId, NOW - 60 * DAY + 60 * 60 * 1000, { name: "create_report", kind: "custom", sessionId: `${userId}-2` }))
    rows.push(event(userId, NOW - 30 * DAY, { name: "invite", kind: "custom", sessionId: `${userId}-3` }))
    rows.push(event(userId, NOW - 2 * DAY, { name: "invite", kind: "custom", sessionId: `${userId}-4` }))
    rows.push(event(userId, NOW - 1 * DAY, { name: "export", kind: "custom", sessionId: `${userId}-5` }))
  }
  for (let i = 0; i < 6; i += 1) {
    const userId = `dropped-${i}`
    rows.push(event(userId, NOW - 60 * DAY, { name: "signup", kind: "custom" }))
    rows.push(event(userId, NOW - 50 * DAY, { sessionId: `${userId}-2` }))
  }
  rows.push(event("new-person", NOW - 2 * DAY))
  rows.push(event("slipping-person", NOW - 60 * DAY, { name: "signup", kind: "custom" }))
  rows.push(event("slipping-person", NOW - 59 * DAY, { name: "create_report", kind: "custom", sessionId: "slip-2" }))
  rows.push(event("slipping-person", NOW - 20 * DAY, { sessionId: "slip-3" }))
  rows.push(event("friction-person", NOW - 2 * DAY, { path: "/checkout", rageClick: true }))

  return buildCustomerInsights(rows, {
    window: 90,
    windowDays: 90,
    since: NOW - 90 * DAY,
    until: NOW,
    personLimit: 50,
  })
}

function view(overrides: Partial<Parameters<typeof CustomerInsightsView>[0]> = {}) {
  return renderToStaticMarkup(
    <CustomerInsightsView
      data={fixture()}
      window={90}
      segment="all"
      tab="overview"
      loading={false}
      error={null}
      personKey={null}
      timeline={null}
      timelineLoading={false}
      timelineError={null}
      exportHref="/api/analytics/customer-insights?format=csv"
      atRiskExportHref="/api/analytics/customer-insights?format=csv&segment=at_risk"
      cofounderHref={(prompt) => `/cofounder?prompt=${encodeURIComponent(prompt)}`}
      onWindow={vi.fn()}
      onSegment={vi.fn()}
      onTab={vi.fn()}
      onRefresh={vi.fn()}
      onPerson={vi.fn()}
      onClosePerson={vi.fn()}
      onCopyAtRisk={vi.fn()}
      onCopyMessage={vi.fn()}
      {...overrides}
    />,
  )
}

describe("CustomerInsightsView", () => {
  it("renders the retention and activation overview, not a page-view vanity grid", () => {
    const html = view()
    expect(html).toContain("Customer insights")
    expect(html).toContain("Active people")
    expect(html).toContain("DAU / MAU")
    expect(html).toContain("Aha! moment")
    expect(html).toContain("What repeat users do")
    expect(html).toContain("Slipping away")
    expect(html).toContain("Draft win-back campaign")
    expect(html).not.toContain("Page views")
  })

  it("renders the cohort heatmap with the Week 8 column", () => {
    const html = view({ tab: "cohorts" })
    expect(html).toContain("Retention by signup week")
    expect(html).toContain("Week 0")
    expect(html).toContain("Week 8")
    expect(html).toContain("Churn diagnosis")
  })

  it("renders actionable diagnostics and the honest email limitation", () => {
    const html = view({ tab: "diagnostics", segment: "at_risk" })
    expect(html).toContain("Insights &amp; recommendations")
    expect(html).toContain("Copy at-risk IDs")
    expect(html).toContain("Copy check-in message")
    expect(html).toContain("Export at-risk list")
    expect(html).toContain("Draft check-in")
    expect(html).toContain("does not receive your customers")
    expect(html).toContain("Friction &amp; feature graveyard")
  })

  it("renders a person timeline drawer", () => {
    const data = fixture()
    const person = data.peopleBySegment.champions[0]
    const html = view({
      personKey: person.key,
      timeline: {
        person,
        events: [
          { at: NOW - 2 * DAY, name: "signup", kind: "custom", path: "/" },
          { at: NOW - 1 * DAY, name: "create_report", kind: "custom", path: "/reports" },
        ],
      },
    })
    expect(html).toContain("User journey")
    expect(html).toContain("create_report")
    expect(html).toContain("Sessions")
  })

  it("shows a loading state, an error state and an empty state instead of fake numbers", () => {
    expect(renderToStaticMarkup(
      <CustomerInsightsView
        data={null}
        window={30}
        segment="all"
        tab="overview"
        loading
        error={null}
        personKey={null}
        timeline={null}
        timelineLoading={false}
        timelineError={null}
        exportHref="/api/analytics/customer-insights?format=csv"
        atRiskExportHref="/api/analytics/customer-insights?format=csv&segment=at_risk"
        cofounderHref={() => "/cofounder"}
        onWindow={vi.fn()}
        onSegment={vi.fn()}
        onTab={vi.fn()}
        onRefresh={vi.fn()}
        onPerson={vi.fn()}
        onClosePerson={vi.fn()}
        onCopyAtRisk={vi.fn()}
        onCopyMessage={vi.fn()}
      />,
    )).toContain("Loading customer insights")

    expect(view({ data: null, loading: false, error: "The database is unavailable." })).toContain(
      "The database is unavailable.",
    )

    const empty = buildCustomerInsights([], {
      window: 30,
      windowDays: 30,
      since: NOW - 30 * DAY,
      until: NOW,
    })
    expect(view({ data: empty, window: 30 })).toContain("No customer data yet")
  })

  it("shows the plan gate instead of an empty report or a feature preview", () => {
    const html = renderToStaticMarkup(<CustomerInsightsLocked denialMessage="Customer insights requires Scale." />)
    expect(html).toContain("not included in your plan")
    expect(html).toContain("Customer insights requires Scale.")
    expect(html).toContain("See plans")
    expect(html).not.toContain("Retention cohorts by signup week")
    expect(html).not.toContain("One-click user timelines and exports")
  })
})
