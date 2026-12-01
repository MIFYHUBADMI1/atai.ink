import { describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))

import {
  ANALYTICS_RETENTION_DAYS,
  parseSummaryWindow,
  toAnalyticsEvents,
  toSummaryResult,
  toTrackResult,
} from "./mapper"
import { ProviderExecutionError } from "@/lib/runtime/router/adapter"

/**
 * First-party analytics mapper guarantees: events are scoped to the trusted
 * project id, properties are reduced to bounded scalars (never credentials),
 * client clocks are clamped, and invalid input is refused loudly.
 */

const NOW = 1_700_000_000_000
const DAY = 24 * 60 * 60 * 1000

describe("toAnalyticsEvents — project scoping", () => {
  it("stamps the trusted project id and environment, not anything from input", () => {
    const docs = toAnalyticsEvents({ events: [{ name: "signup" }] }, "proj_trusted", "production", NOW)
    expect(docs).toHaveLength(1)
    expect(docs[0].projectId).toBe("proj_trusted")
    expect(docs[0].environment).toBe("production")
    expect(docs[0].recordedAt).toBe(NOW)
  })

  it("rejects an attempt to inject a project id through the event body", () => {
    expect(() =>
      toAnalyticsEvents({ events: [{ name: "signup", projectId: "proj_evil" }] }, "proj_trusted", "development", NOW),
    ).toThrow(ProviderExecutionError)
  })

  it("sets a 90-day TTL expiry", () => {
    const [doc] = toAnalyticsEvents({ events: [{ name: "x" }] }, "p", "development", NOW)
    expect(doc.expiresAt.getTime()).toBe(NOW + ANALYTICS_RETENTION_DAYS * DAY)
  })
})

describe("toAnalyticsEvents — what a visit is made of", () => {
  it("keeps the shape of a page view: kind, path, session, device", () => {
    const [doc] = toAnalyticsEvents(
      {
        events: [
          {
            name: "page_view",
            kind: "page_view",
            path: "/orders/12345?ref=email#top",
            sessionId: "sess_1",
            device: "mobile",
            referrer: "https://www.google.com/search?q=x",
          },
        ],
      },
      "p",
      "production",
      NOW,
    )

    expect(doc.kind).toBe("page_view")
    // Ids collapse so `/orders/1` and `/orders/2` are one page in every funnel.
    expect(doc.path).toBe("/orders/:id")
    expect(doc.sessionId).toBe("sess_1")
    expect(doc.device).toBe("mobile")
    // The full URL is kept (attribution needs the path), cleaned of credentials.
    expect(doc.referrer).toBe("https://www.google.com/search?q=x")
    expect(doc.referrerHost).toBe("www.google.com")
    expect(doc.channel).toBe("organic")
  })

  it("keeps current attribution separate from first touch", () => {
    const [doc] = toAnalyticsEvents(
      {
        events: [
          {
            name: "purchase",
            kind: "conversion",
            path: "/checkout",
            utm: { source: "Google", medium: "CPC", campaign: "Spring" },
            firstTouch: {
              channel: "organic",
              landingPath: "/",
              referrer: "https://www.google.com/search?q=atai",
              utm: { source: "google", medium: "organic" },
            },
            geo: { country: "GB", region: "England", city: "London" },
            revenue: { amount: 49.99, currency: "usd" },
            scrollDepth: 90,
            form: { id: "checkout", status: "submit" },
            rageClick: true,
            deadClick: false,
            clickPosition: { xPct: 120, yPct: 25 },
          },
        ],
      },
      "p",
      "production",
      NOW,
    )

    expect(doc.channel).toBe("paid")
    expect(doc.utm).toEqual({ source: "google", medium: "cpc", campaign: "Spring" })
    expect(doc.firstTouch?.channel).toBe("organic")
    expect(doc.geo).toEqual({ country: "GB", region: "England", city: "London" })
    expect(doc.revenueMinor).toBe(4999)
    expect(doc.currency).toBe("USD")
    expect(doc.scrollDepth).toBe(90)
    expect(doc.form).toEqual({ id: "checkout", status: "submit" })
    expect(doc.rageClick).toBe(true)
    expect(doc.deadClick).toBeUndefined()
    expect(doc.clickPosition).toEqual({ xPct: 100, yPct: 25 })
  })

  it("keeps a click label bounded, and drops a device it does not recognise", () => {
    const [doc] = toAnalyticsEvents(
      {
        events: [
          {
            name: "click",
            kind: "click",
            path: "/pricing",
            device: "smart-fridge",
            element: { role: "BUTTON", label: "  Start   free trial " },
          },
        ],
      },
      "p",
      "production",
      NOW,
    )

    expect(doc.element).toEqual({ role: "button", label: "Start free trial" })
    expect(doc.device).toBeUndefined()
  })

  it("keeps a leave duration and rounds it", () => {
    const [doc] = toAnalyticsEvents(
      { events: [{ name: "page_leave", kind: "page_leave", path: "/", durationMs: 1234.6 }] },
      "p",
      "production",
      NOW,
    )
    expect(doc.durationMs).toBe(1235)
  })

  it("keeps the user id and event id used for correlation and dedupe", () => {
    const [doc] = toAnalyticsEvents(
      {
        events: [
          {
            name: "signup",
            kind: "conversion",
            visitorId: "visitor_1",
            userId: "user_42",
            eventId: "evt_1",
          },
        ],
      },
      "p",
      "production",
      NOW,
    )

    expect(doc.visitorId).toBe("visitor_1")
    expect(doc.userId).toBe("user_42")
    expect(doc.eventId).toBe("evt_1")
  })

  it("treats an unknown kind as a custom event and keeps the app's name", () => {
    const [doc] = toAnalyticsEvents({ events: [{ name: "checkout_started", kind: "nonsense" }] }, "p", "production", NOW)
    expect(doc.kind).toBe("custom")
    expect(doc.name).toBe("checkout_started")
  })

  it("names a page view by its kind, whatever the caller called it", () => {
    const [doc] = toAnalyticsEvents({ events: [{ name: "Viewed pricing", kind: "page_view", path: "/pricing" }] }, "p", "production", NOW)
    expect(doc.name).toBe("page_view")
  })

  it("refuses a nested object smuggled into a click element", () => {
    expect(() =>
      toAnalyticsEvents(
        { events: [{ name: "click", kind: "click", element: { role: "button", label: "x", payload: { a: 1 } } }] },
        "p",
        "production",
        NOW,
      ),
    ).toThrow(ProviderExecutionError)
  })
})

describe("toAnalyticsEvents — property sanitization", () => {
  it("drops credential-like keys", () => {
    const [doc] = toAnalyticsEvents(
      {
        events: [
          {
            name: "x",
            properties: {
              api_key: "sk-live-123",
              apiKey: "secret",
              token: "abc",
              secret: "s",
              authorization: "Bearer x",
              password: "p",
              credential: "c",
              cookie: "sess",
              plan: "pro",
            },
          },
        ],
      },
      "p",
      "development",
      NOW,
    )
    expect(doc.properties).toEqual({ plan: "pro" })
  })

  it("keeps only scalar values and drops objects/arrays/null", () => {
    const [doc] = toAnalyticsEvents(
      { events: [{ name: "x", properties: { s: "ok", n: 3, b: true, obj: { a: 1 }, arr: [1], nil: null } }] },
      "p",
      "development",
      NOW,
    )
    expect(doc.properties).toEqual({ s: "ok", n: 3, b: true })
  })

  it("truncates long string values to 500 chars", () => {
    const [doc] = toAnalyticsEvents(
      { events: [{ name: "x", properties: { big: "a".repeat(900) } }] },
      "p",
      "development",
      NOW,
    )
    expect((doc.properties?.big as string).length).toBe(500)
  })

  it("omits properties entirely when nothing scalar survives", () => {
    const [doc] = toAnalyticsEvents(
      { events: [{ name: "x", properties: { token: "x", obj: {} } }] },
      "p",
      "development",
      NOW,
    )
    expect(doc.properties).toBeUndefined()
  })
})

describe("toAnalyticsEvents — timestamp clamping", () => {
  it("keeps an in-range client timestamp", () => {
    const ts = NOW - DAY
    const [doc] = toAnalyticsEvents({ events: [{ name: "x", timestamp: ts }] }, "p", "development", NOW)
    expect(doc.timestamp).toBe(ts)
  })

  it("falls back to server time for far-past or future timestamps", () => {
    const [past] = toAnalyticsEvents({ events: [{ name: "x", timestamp: NOW - 30 * DAY }] }, "p", "development", NOW)
    const [future] = toAnalyticsEvents({ events: [{ name: "x", timestamp: NOW + DAY }] }, "p", "development", NOW)
    expect(past.timestamp).toBe(NOW)
    expect(future.timestamp).toBe(NOW)
  })
})

describe("toAnalyticsEvents — validation", () => {
  it("refuses an empty batch", () => {
    expect(() => toAnalyticsEvents({ events: [] }, "p", "development", NOW)).toThrow(ProviderExecutionError)
  })

  it("refuses more than 100 events", () => {
    const events = Array.from({ length: 101 }, (_, i) => ({ name: `e${i}` }))
    expect(() => toAnalyticsEvents({ events }, "p", "development", NOW)).toThrow(ProviderExecutionError)
  })

  it("refuses a blank event name", () => {
    expect(() => toAnalyticsEvents({ events: [{ name: "   " }] }, "p", "development", NOW)).toThrow(ProviderExecutionError)
  })
})

describe("parseSummaryWindow", () => {
  it("defaults to 7 days", () => {
    expect(parseSummaryWindow({})).toBe(7)
    expect(parseSummaryWindow(undefined)).toBe(7)
  })
  it("accepts a valid window", () => {
    expect(parseSummaryWindow({ windowDays: 30 })).toBe(30)
  })
  it("refuses out-of-range or non-integer windows", () => {
    expect(() => parseSummaryWindow({ windowDays: 0 })).toThrow(ProviderExecutionError)
    expect(() => parseSummaryWindow({ windowDays: 91 })).toThrow(ProviderExecutionError)
    expect(() => parseSummaryWindow({ windowDays: 1.5 })).toThrow(ProviderExecutionError)
  })
})

describe("result envelopes", () => {
  it("tags results as the first-party atai provider", () => {
    expect(toTrackResult(2)).toEqual({ provider: "atai", data: { accepted: 2 } })
    const summary = {
      windowDays: 7,
      since: NOW,
      sampled: false,
      totalEvents: 0,
      pageViews: 0,
      sessions: 0,
      uniqueVisitors: 0,
      returningVisitors: 0,
      newVisitors: 0,
      pagesPerSession: 0,
      bounceRate: 0,
      topEvents: [],
      topPages: [],
      entryPages: [],
      exitPages: [],
      topClicks: [],
      daily: [],
      devices: [],
      referrers: [],
      directSessions: 0,
      journeys: [],
      eventCounts: [],
      customEvents: [],
      conversions: [],
      signals: [],
    }
    expect(toSummaryResult(summary)).toEqual({ provider: "atai", data: summary })
  })
})