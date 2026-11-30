/**
 * @atai-group/sdk — analytics capability tests.
 *
 * The runtime is mocked at `fetch` level so the test can assert the exact wire
 * body and the response shape the SDK exposes to the application.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { Atai } from "../src/client"
import { AtaiError } from "../src/errors"
import { jsonResponse } from "./config.test"

const KEY = "atai_production_analyticsTestKey12"

function client(): Atai {
  return new Atai({ apiKey: KEY, baseUrl: "https://runtime.test" })
}

function envelope(operation: string, data: unknown): Response {
  return jsonResponse(200, {
    ok: true,
    data: { requestId: "rtreq_analytics0123456789", capability: "analytics", operation, data },
  })
}

function summaryPayload(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    windowDays: 7,
    since: 1_700_000_000_000,
    sampled: false,
    totalEvents: 12,
    pageViews: 8,
    sessions: 4,
    uniqueVisitors: 3,
    returningVisitors: 1,
    newVisitors: 2,
    pagesPerSession: 2,
    bounceRate: 0.25,
    medianSessionMs: 30_000,
    topEvents: [{ name: "page_view", count: 8 }],
    topPages: [{ path: "/", views: 5, visitors: 3, exits: 1, medianMs: 20_000 }],
    entryPages: [{ path: "/", sessions: 3 }],
    exitPages: [{ path: "/checkout", sessions: 2 }],
    topClicks: [{ label: "Buy", role: "button", path: "/", count: 2 }],
    daily: [{ date: "2026-01-01", pageViews: 8, events: 12, sessions: 4, visitors: 3 }],
    devices: [{ device: "mobile", sessions: 3 }],
    referrers: [{ host: "linkedin.com", sessions: 1 }],
    directSessions: 3,
    journeys: [{ steps: ["/", "/checkout"], sessions: 2 }],
    eventCounts: [{ name: "page_view", count: 8 }],
    customEvents: [{ name: "opened_pricing", count: 1 }],
    conversions: [{ name: "signup", count: 2 }],
    signals: ["Visitors are moving from / to /checkout."],
    ...overrides,
  }
}

beforeEach(() => {
  vi.unstubAllGlobals()
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("Analytics capability", () => {
  it("posts a track batch with the conversion kind and returns the accepted count", async () => {
    const fetchMock = vi.fn().mockResolvedValue(envelope("track", { accepted: 2 }))
    vi.stubGlobal("fetch", fetchMock)

    const result = await client().analytics.track({
      events: [
        { name: "signup", kind: "conversion", visitorId: "v1", properties: { plan: "trial" } },
        { name: "opened_pricing", kind: "custom", visitorId: "v1" },
      ],
    })

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toBe("https://runtime.test/api/runtime/v1")
    expect(init.method).toBe("POST")
    const body = JSON.parse(String(init.body)) as Record<string, unknown>
    expect(body).toMatchObject({
      capability: "analytics",
      operation: "track",
      input: {
        events: [
          { name: "signup", kind: "conversion", visitorId: "v1", properties: { plan: "trial" } },
          { name: "opened_pricing", kind: "custom", visitorId: "v1" },
        ],
      },
    })
    expect(result.accepted).toBe(2)
  })

  it("rejects an empty batch before it reaches the network", async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal("fetch", fetchMock)

    await expect(client().analytics.track({ events: [] })).rejects.toBeInstanceOf(AtaiError)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("reads the full product summary, including conversions and direct traffic", async () => {
    const fetchMock = vi.fn().mockResolvedValue(envelope("summary", summaryPayload()))
    vi.stubGlobal("fetch", fetchMock)

    const summary = await client().analytics.summary({ windowDays: 7 })

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    const body = JSON.parse(String(init.body)) as Record<string, unknown>
    expect(body).toMatchObject({ capability: "analytics", operation: "summary", input: { windowDays: 7 } })
    expect(summary.sessions).toBe(4)
    expect(summary.pageViews).toBe(8)
    expect(summary.medianSessionMs).toBe(30_000)
    expect(summary.directSessions).toBe(3)
    expect(summary.referrers).toEqual([{ host: "linkedin.com", sessions: 1 }])
    expect(summary.conversions).toEqual([{ name: "signup", count: 2 }])
    expect(summary.customEvents).toEqual([{ name: "opened_pricing", count: 1 }])
  })

  it("rejects a summary that does not carry the product fields", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(envelope("summary", { windowDays: 7, totalEvents: 1 })),
    )

    await expect(client().analytics.summary()).rejects.toMatchObject({ code: "atai_invalid_response" })
  })
})
