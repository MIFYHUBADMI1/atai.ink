import { describe, expect, it } from "vitest"

import { buildPageDiagnostics } from "./page-diagnostics"
import type { ProductEvent } from "./summary"

const base = { timestamp: 1 }

describe("page diagnostics", () => {
  it("attributes conversions and exits to the pages the session touched", () => {
    const events: ProductEvent[] = [
      { ...base, kind: "page_view", name: "page_view", path: "/", sessionId: "s1", visitorId: "v1", timestamp: 1 },
      { ...base, kind: "page_view", name: "page_view", path: "/pricing", sessionId: "s1", visitorId: "v1", timestamp: 2 },
      {
        ...base,
        kind: "conversion",
        name: "signup",
        path: "/pricing",
        sessionId: "s1",
        visitorId: "v1",
        revenueMinor: 4900,
        currency: "USD",
        timestamp: 3,
      },
      { ...base, kind: "page_view", name: "page_view", path: "/pricing", sessionId: "s2", visitorId: "v2", timestamp: 4 },
      { ...base, kind: "page_leave", name: "page_leave", path: "/pricing", sessionId: "s2", visitorId: "v2", durationMs: 2000, timestamp: 5 },
      { ...base, kind: "page_view", name: "page_view", path: "/", sessionId: "s3", visitorId: "v3", timestamp: 6 },
      { ...base, kind: "page_view", name: "page_view", path: "/pricing", sessionId: "s3", visitorId: "v3", timestamp: 7 },
    ]

    const pages = buildPageDiagnostics(events)
    const pricing = pages.find((page) => page.path === "/pricing")
    const home = pages.find((page) => page.path === "/")

    expect(pricing).toMatchObject({
      views: 3,
      sessions: 3,
      visitors: 3,
      exits: 3,
      conversions: 1,
      converters: 1,
      revenueMinor: 4900,
      currency: "USD",
      medianMs: 2000,
    })
    expect(pricing?.conversionRate).toBeCloseTo(1 / 3, 3)
    expect(home).toMatchObject({ views: 2, sessions: 2, visitors: 2, exits: 0, conversions: 1, converters: 1 })
  })

  it("counts dead and rage clicks, scroll depth and click volume on their page", () => {
    const events: ProductEvent[] = [
      {
        ...base,
        kind: "page_view",
        name: "page_view",
        path: "/checkout",
        sessionId: "s1",
        visitorId: "v1",
        timestamp: 1,
      },
      {
        ...base,
        kind: "click",
        name: "click",
        path: "/checkout",
        sessionId: "s1",
        visitorId: "v1",
        deadClick: true,
        timestamp: 2,
      },
      {
        ...base,
        kind: "click",
        name: "click",
        path: "/checkout",
        sessionId: "s1",
        visitorId: "v1",
        rageClick: true,
        timestamp: 3,
      },
      {
        ...base,
        kind: "custom",
        name: "scroll",
        path: "/checkout",
        sessionId: "s1",
        visitorId: "v1",
        scrollDepth: 40,
        timestamp: 4,
      },
      {
        ...base,
        kind: "custom",
        name: "scroll",
        path: "/checkout",
        sessionId: "s1",
        visitorId: "v1",
        scrollDepth: 60,
        timestamp: 5,
      },
    ]

    const [checkout] = buildPageDiagnostics(events)
    expect(checkout).toMatchObject({
      path: "/checkout",
      clicks: 2,
      deadClicks: 1,
      rageClicks: 1,
      scrollDepth: 50,
    })
  })

  it("does not invent revenue when a page recorded two currencies", () => {
    const events: ProductEvent[] = [
      { ...base, kind: "conversion", name: "order", path: "/pricing", sessionId: "s1", visitorId: "v1", revenueMinor: 100, currency: "USD", timestamp: 1 },
      { ...base, kind: "conversion", name: "order", path: "/pricing", sessionId: "s2", visitorId: "v2", revenueMinor: 200, currency: "EUR", timestamp: 2 },
    ]

    const [pricing] = buildPageDiagnostics(events)
    expect(pricing.revenueMinor).toBeUndefined()
    expect(pricing.currency).toBeUndefined()
    expect(pricing.conversions).toBe(2)
  })
})
