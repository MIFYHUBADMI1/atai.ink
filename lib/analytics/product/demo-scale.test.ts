import { describe, expect, it } from "vitest"

import { summariseProduct, type ProductEvent } from "./summary"
import { scaleProductFunnel, scaleProductRetention, scaleProductSummary } from "./demo-scale"

const NOW = Date.UTC(2026, 11, 14, 12, 0, 0)
const SINCE = NOW - 30 * 86_400_000

const events: ProductEvent[] = [
  { name: "session_start", sessionId: "s1", visitorId: "v1", timestamp: NOW - 10_000, channel: "organic", geo: { country: "US" } },
  { name: "page_view", kind: "page_view", path: "/", sessionId: "s1", visitorId: "v1", timestamp: NOW - 9_000, channel: "organic", geo: { country: "US" } },
  { name: "click", kind: "click", path: "/", element: { label: "See plans" }, sessionId: "s1", visitorId: "v1", timestamp: NOW - 8_000, channel: "organic" },
  { name: "page_view", kind: "page_view", path: "/plans", sessionId: "s2", visitorId: "v2", timestamp: NOW - 7_000, channel: "referral" },
  { name: "conversion", kind: "conversion", name: "signup", path: "/plans", sessionId: "s2", visitorId: "v2", revenueMinor: 4_900, currency: "USD", timestamp: NOW - 6_000, channel: "referral" },
]

describe("demo analytics scaling", () => {
  it("scales counts without changing percentages or medians", () => {
    const summary = summariseProduct(events, { windowDays: 30, since: SINCE })
    const scaled = scaleProductSummary(summary, 1_000)

    expect(scaled.sessions).toBe(summary.sessions * 1_000)
    expect(scaled.pageViews).toBe(summary.pageViews * 1_000)
    expect(scaled.visitors).toBe(summary.visitors * 1_000)
    expect(scaled.conversionRate).toBe(summary.conversionRate)
    expect(scaled.bounceRate).toBe(summary.bounceRate)
    expect(scaled.revenue.totalMinor).toBe((summary.revenue.totalMinor ?? 0) * 1_000)
    expect(scaled.topPages[0]?.views).toBe((summary.topPages[0]?.views ?? 0) * 1_000)
  })

  it("scales funnel and retention counts, not their rates", () => {
    const funnel = { steps: [{ index: 0, label: "/", reached: 2, conversionRate: 1, dropped: 0, dropOffRate: 0 }], overallConversionRate: 1, scope: "session" as const, sampled: false }
    const retention = { unit: "week" as const, periods: 2, cohorts: [{ cohort: "2026-12-07", users: 3, retained: [3, 1] }], sampled: false }

    expect(scaleProductFunnel(funnel, 10).steps[0]?.reached).toBe(20)
    expect(scaleProductFunnel(funnel, 10).steps[0]?.conversionRate).toBe(1)
    expect(scaleProductRetention(retention, 10).cohorts[0]?.users).toBe(30)
    expect(scaleProductRetention(retention, 10).cohorts[0]?.retained).toEqual([30, 10])
  })
})
