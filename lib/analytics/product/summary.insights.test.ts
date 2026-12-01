import { describe, expect, it } from "vitest"

import { summariseProduct, type ProductEvent } from "./summary"

const NOW = Date.UTC(2026, 10, 20, 12, 0, 0)
const DAY = 24 * 60 * 60 * 1000
const SINCE = NOW - 7 * DAY

function event(overrides: Partial<ProductEvent>): ProductEvent {
  return {
    kind: "page_view",
    name: "page_view",
    sessionId: "s1",
    visitorId: "v1",
    timestamp: NOW - DAY,
    ...overrides,
  }
}

describe("summariseProduct — attribution, revenue and engagement", () => {
  it("counts channels, campaigns and full referrer URLs", () => {
    const summary = summariseProduct(
      [
        event({
          path: "/",
          channel: "paid",
          referrer: "https://ads.example/click",
          referrerHost: "ads.example",
          utm: { source: "google", medium: "cpc", campaign: "spring" },
        }),
      ],
      { windowDays: 7, since: SINCE },
    )
    expect(summary.channels[0]).toMatchObject({ channel: "paid", sessions: 1, visitors: 1 })
    expect(summary.campaigns[0]).toMatchObject({ source: "google", medium: "cpc", campaign: "spring", sessions: 1 })
    expect(summary.referrerUrls[0]).toMatchObject({ host: "ads.example", sessions: 1 })
  })

  it("attributes a visit once, so a paid landing and a later click are not also direct", () => {
    const summary = summariseProduct(
      [
        event({ path: "/", channel: "paid", utm: { source: "google", medium: "cpc" }, timestamp: NOW - 2_000 }),
        event({ kind: "click", name: "click", path: "/", timestamp: NOW - 1_000 }),
      ],
      { windowDays: 7, since: SINCE },
    )
    expect(summary.channels).toEqual([{ channel: "paid", sessions: 1, visitors: 1 }])
  })

  it("adds revenue by currency and a conversion rate without mixing currencies", () => {
    const summary = summariseProduct(
      [
        event({ path: "/", timestamp: NOW - 2_000 }),
        event({ kind: "conversion", name: "purchase", path: "/thanks", timestamp: NOW - 1_000, revenueMinor: 2500, currency: "USD" }),
        event({ sessionId: "s2", visitorId: "v2", kind: "conversion", name: "purchase", path: "/thanks", timestamp: NOW - 1_000, revenueMinor: 1000, currency: "EUR" }),
      ],
      { windowDays: 7, since: SINCE },
    )
    expect(summary.revenue.byCurrency.map((row) => row.currency).sort()).toEqual(["EUR", "USD"])
    expect(summary.revenue.totalMinor).toBeUndefined()
    expect(summary.conversionStats[0]).toMatchObject({ name: "purchase", count: 2 })
    expect(summary.uniqueConverters).toBe(2)
    expect(summary.conversionRate).toBe(1)
  })

  it("rolls up scroll, forms, friction and intent", () => {
    const summary = summariseProduct(
      [
        event({ path: "/", scrollDepth: 90, timestamp: NOW - 5_000 }),
        event({ kind: "custom", name: "form_start", path: "/", form: { id: "checkout", status: "start" }, timestamp: NOW - 4_000 }),
        event({ kind: "custom", name: "form_submit", path: "/", form: { id: "checkout", status: "submit" }, timestamp: NOW - 3_000 }),
        event({ kind: "click", name: "rage_click", path: "/", rageClick: true, element: { label: "Pay" }, timestamp: NOW - 2_000 }),
        event({ kind: "click", name: "dead_click", path: "/", deadClick: true, element: { label: "Help" }, timestamp: NOW - 1_000 }),
        event({ kind: "conversion", name: "signup", path: "/pricing", timestamp: NOW - 500 }),
      ],
      { windowDays: 7, since: SINCE },
    )
    expect(summary.scroll.averageDepth).toBe(90)
    expect(summary.forms[0]).toMatchObject({ id: "checkout", started: 1, submitted: 1, completionRate: 1 })
    expect(summary.engagement.rageClicks).toBe(1)
    expect(summary.engagement.deadClicks).toBe(1)
    expect(summary.intent.averageScore).toBeGreaterThanOrEqual(40)
    expect(summary.intent.high).toBe(1)
  })

  it("keeps geography in separate country, region and city rollups", () => {
    const summary = summariseProduct(
      [
        event({ path: "/", geo: { country: "GB", region: "England", city: "London" } }),
        event({ sessionId: "s2", visitorId: "v2", path: "/", geo: { country: "US", region: "CA", city: "SF" } }),
      ],
      { windowDays: 7, since: SINCE },
    )
    expect(summary.geo.countries.map((row) => row.name).sort()).toEqual(["GB", "US"])
    expect(summary.geo.regions).toHaveLength(2)
    expect(summary.geo.cities).toHaveLength(2)
  })
})
