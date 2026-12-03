import { describe, expect, it } from "vitest"

import type { ProductEvent } from "./summary"
import {
  buildFunnel,
  buildRetention,
  buildTimeline,
  compareSummaries,
  filterProductEvents,
  reconcileComparisonWithBaseline,
} from "./insights"
import { summariseProduct } from "./summary"

const NOW = Date.UTC(2026, 10, 20, 12, 0, 0)
const DAY = 24 * 60 * 60 * 1000
const SINCE = NOW - 30 * DAY

function view(sessionId: string, path: string, at: number, extra: Partial<ProductEvent> = {}): ProductEvent {
  return { kind: "page_view", name: "page_view", path, sessionId, visitorId: sessionId, timestamp: at, ...extra }
}

describe("buildFunnel", () => {
  it("counts only sessions that reached every step in order", () => {
    const events: ProductEvent[] = [
      view("s1", "/", NOW - 3_000),
      view("s1", "/pricing", NOW - 2_000),
      view("s1", "/signup", NOW - 1_000),
      view("s2", "/", NOW - 3_000),
      view("s2", "/signup", NOW - 1_000),
      view("s3", "/", NOW - 3_000),
    ]
    const funnel = buildFunnel(events, [
      { type: "page", value: "/" },
      { type: "page", value: "/pricing" },
      { type: "page", value: "/signup" },
    ])
    expect(funnel.steps.map((step) => step.reached)).toEqual([3, 1, 1])
    expect(funnel.steps[1].dropped).toBe(2)
    expect(funnel.overallConversionRate).toBeCloseTo(1 / 3, 3)
    expect(funnel.scope).toBe("session")
  })

  it("can count a visitor across sessions", () => {
    const events: ProductEvent[] = [
      view("s1", "/", NOW - 3_000, { visitorId: "v1" }),
      view("s2", "/pricing", NOW - 2_000, { visitorId: "v1" }),
    ]
    const funnel = buildFunnel(
      events,
      [
        { type: "page", value: "/" },
        { type: "page", value: "/pricing" },
      ],
      { scope: "visitor" },
    )
    expect(funnel.steps[1].reached).toBe(1)
  })
})

describe("buildRetention", () => {
  it("groups visitors by their first week and counts the periods they returned in", () => {
    const events: ProductEvent[] = [
      view("s1", "/", NOW - 15 * DAY, { visitorId: "v1" }),
      view("s2", "/", NOW - 8 * DAY, { visitorId: "v1" }),
      view("s3", "/", NOW - 14 * DAY, { visitorId: "v2" }),
      view("s4", "/", NOW - 1 * DAY, { visitorId: "v3" }),
    ]
    const retention = buildRetention(events, { unit: "week", periods: 4 })
    expect(retention.unit).toBe("week")
    expect(retention.cohorts.length).toBeGreaterThanOrEqual(2)
    const first = retention.cohorts.find((cohort) => cohort.users === 2)
    expect(first?.retained[0]).toBe(2)
    expect(first?.retained[1]).toBe(1)
  })
})

describe("buildTimeline", () => {
  it("returns sessions newest first with an intent score", () => {
    const events: ProductEvent[] = [
      view("s1", "/", NOW - 5_000),
      view("s1", "/pricing", NOW - 4_000),
      { kind: "conversion", name: "signup", sessionId: "s1", visitorId: "s1", timestamp: NOW - 3_000 },
      view("s2", "/", NOW - 1_000),
    ]
    const timeline = buildTimeline(events)
    expect(timeline.map((session) => session.sessionId)).toEqual(["s2", "s1"])
    expect(timeline[1].intentScore).toBeGreaterThan(timeline[0].intentScore)
  })
})

describe("filters and comparison", () => {
  it("filters events without widening the project", () => {
    const events = [
      view("s1", "/", NOW - 2_000, { channel: "organic", geo: { country: "GB" } }),
      view("s1", "/pricing", NOW - 1_000, { channel: "paid", geo: { country: "US" } }),
    ]
    expect(filterProductEvents(events, { channel: "paid" })).toHaveLength(1)
    expect(filterProductEvents(events, { country: "GB" })).toHaveLength(1)
  })

  it("compares two windows with honest nulls when the previous value was zero", () => {
    const current = summariseProduct([view("s1", "/", NOW - 1_000)], { windowDays: 7, since: NOW - 7 * DAY })
    const previous = summariseProduct([], { windowDays: 7, since: SINCE })
    const comparison = compareSummaries(current, previous)
    expect(comparison.sessions.current).toBe(1)
    expect(comparison.sessions.changePct).toBeNull()
  })

  it("never adds different currencies into one revenue comparison", () => {
    const conversion = (currency: string) =>
      view("s1", "/thanks", NOW - 1_000, { kind: "conversion", name: "purchase", revenueMinor: 2500, currency })
    const current = summariseProduct([conversion("USD")], { windowDays: 7, since: NOW - 7 * DAY })
    const previous = summariseProduct([conversion("EUR")], { windowDays: 7, since: SINCE })
    const comparison = compareSummaries(current, previous)

    expect(comparison.revenueComparable).toBe(false)
    expect(comparison.revenueMinor.current).toBe(0)
    expect(comparison.revenueCurrency).toBeUndefined()
  })

  it("compares revenue when both windows share one currency", () => {
    const conversion = (currency: string) =>
      view("s1", "/thanks", NOW - 1_000, { kind: "conversion", name: "purchase", revenueMinor: 2500, currency })
    const current = summariseProduct([conversion("USD")], { windowDays: 7, since: NOW - 7 * DAY })
    const previous = summariseProduct([conversion("USD")], { windowDays: 7, since: SINCE })
    const comparison = compareSummaries(current, previous)

    expect(comparison.revenueComparable).toBe(true)
    expect(comparison.revenueCurrency).toBe("USD")
    expect(comparison.revenueMinor.current).toBe(2500)
  })

  it("rebuilds the current side of a promotion baseline from the latest summary", () => {
    const baselineSummary = summariseProduct([], { windowDays: 30, since: SINCE })
    const baseline = {
      ...baselineSummary,
      sessions: 8,
      visitors: 6,
      pageViews: 20,
      uniqueConverters: 1,
      conversionRate: 0.1,
      medianSessionMs: 60_000,
      bounceRate: 0.5,
      medianPagesPerSession: 2,
      revenue: {
        totalMinor: 1_000,
        currency: "USD",
        byCurrency: [{ currency: "USD", totalMinor: 1_000, conversions: 1 }],
        averageOrderValueMinor: 1_000,
      },
    }
    const live = {
      ...baseline,
      sessions: 100,
      visitors: 80,
      pageViews: 300,
      uniqueConverters: 10,
      conversionRate: 0.2,
      medianSessionMs: 90_000,
      bounceRate: 0.3,
      medianPagesPerSession: 3,
      revenue: {
        totalMinor: 10_000,
        currency: "USD",
        byCurrency: [{ currency: "USD", totalMinor: 10_000, conversions: 10 }],
        averageOrderValueMinor: 1_000,
      },
    }

    const reconciled = reconcileComparisonWithBaseline(live, compareSummaries(baseline, baseline))

    expect(reconciled.sessions).toEqual({ current: 100, previous: 8, changePct: 1150 })
    expect(reconciled.bounceRate).toEqual({ current: 0.3, previous: 0.5, changePct: -40 })
    expect(reconciled.medianPagesPerSession).toEqual({ current: 3, previous: 2, changePct: 50 })
    expect(reconciled.medianSessionMs).toEqual({ current: 90_000, previous: 60_000, changePct: 50 })
    expect(reconciled.revenueComparable).toBe(true)
    expect(reconciled.revenueMinor).toEqual({ current: 10_000, previous: 1_000, changePct: 900 })
  })
})
