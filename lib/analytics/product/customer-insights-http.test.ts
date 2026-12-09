import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  getCustomerInsights: vi.fn(),
  getCustomerPersonTimeline: vi.fn(),
}))

vi.mock("./customer-insights-service", () => ({
  getCustomerInsights: mocks.getCustomerInsights,
  getCustomerPersonTimeline: mocks.getCustomerPersonTimeline,
}))

import { buildCustomerInsights, type CustomerPerson } from "./customer-insights"
import { customerInsightsResponse } from "./customer-insights-http"

const NOW = Date.UTC(2026, 5, 1, 12)

function emptyInsights(windowDays = 30) {
  return buildCustomerInsights([], {
    window: windowDays === 90 ? 90 : 30,
    windowDays,
    since: NOW - windowDays * 24 * 60 * 60 * 1000,
    until: NOW,
  })
}

const person: CustomerPerson = {
  key: "p1:u:alice",
  id: "alice",
  identified: true,
  projectId: "p1",
  segment: "champions",
  firstSeenAt: NOW - 10_000,
  lastSeenAt: NOW - 1_000,
  signupAt: NOW - 10_000,
  lastSeenDaysAgo: 0,
  sessions: 3,
  activeDays: 3,
  coreActions: 2,
  paid: false,
  revenueMinor: 0,
  currency: null,
  riskScore: 0,
  topActions: ["create_report"],
}

describe("customerInsightsResponse", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.getCustomerInsights.mockResolvedValue(emptyInsights())
    mocks.getCustomerPersonTimeline.mockResolvedValue({ person, events: [] })
  })

  it("returns the JSON report for the requested window", async () => {
    const response = await customerInsightsResponse(
      ["p1"],
      new Request("http://localhost/api/analytics/customer-insights?window=7"),
    )

    expect(response.status).toBe(200)
    expect(mocks.getCustomerInsights).toHaveBeenCalledWith(["p1"], { window: 7 })
    expect(await response.json()).toMatchObject({ ok: true })
  })

  it("returns a CSV with an exact segment and content disposition", async () => {
    mocks.getCustomerInsights.mockResolvedValueOnce(emptyInsights(90))
    const response = await customerInsightsResponse(
      ["p1"],
      new Request("http://localhost/api/analytics/customer-insights?format=csv&segment=at_risk&window=90"),
    )

    expect(response.status).toBe(200)
    expect(response.headers.get("content-type")).toContain("text/csv")
    expect(response.headers.get("content-disposition")).toContain("customer-insights-at_risk-90d.csv")
    expect(await response.text()).toContain("person_id")
    expect(mocks.getCustomerInsights).toHaveBeenCalledWith(["p1"], { window: 90, personLimit: 5_000 })
  })

  it("returns one person's timeline and a 404 when they are not in the window", async () => {
    const found = await customerInsightsResponse(
      ["p1"],
      new Request("http://localhost/api/analytics/customer-insights?personKey=p1%3Au%3Aalice"),
    )
    expect(found.status).toBe(200)
    expect(await found.json()).toMatchObject({ ok: true, data: { person: { id: "alice" } } })

    mocks.getCustomerPersonTimeline.mockResolvedValueOnce(null)
    const missing = await customerInsightsResponse(
      ["p1"],
      new Request("http://localhost/api/analytics/customer-insights?personKey=p1%3Au%3Amissing"),
    )
    expect(missing.status).toBe(404)
  })

  it("refuses an oversized person reference before reading", async () => {
    const response = await customerInsightsResponse(
      ["p1"],
      new Request(`http://localhost/api/analytics/customer-insights?personKey=${"x".repeat(400)}`),
    )

    expect(response.status).toBe(400)
    expect(mocks.getCustomerPersonTimeline).not.toHaveBeenCalled()
  })
})
