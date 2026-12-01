/**
 * @atai-group/sdk — calendar capability tests.
 *
 * The wire body must match the Runtime API's strict Cal.com mapper:
 * `listBookings` takes `limit`/`status`, and `createBooking` takes
 * `start`/`eventTypeId`/`attendee` — never the old title/time pair.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { Atai } from "../src/client"
import { AtaiError } from "../src/errors"
import { jsonResponse } from "./config.test"

const KEY = "atai_production_calendarTestKey12"

function client(): Atai {
  return new Atai({ apiKey: KEY, baseUrl: "https://runtime.test" })
}

function envelope(operation: string, data: unknown): Response {
  return jsonResponse(200, {
    ok: true,
    data: { requestId: "rtreq_calendar0123456789", capability: "calendar", operation, data },
  })
}

beforeEach(() => {
  vi.unstubAllGlobals()
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("Calendar capability", () => {
  it("lists bookings with limit and status", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      envelope("listBookings", {
        bookings: [{ id: "1", uid: "bk_1", start: "2026-10-02T09:00:00Z", status: "accepted" }],
      }),
    )
    vi.stubGlobal("fetch", fetchMock)

    const result = await client().calendar.listBookings({ limit: 10, status: "upcoming" })

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(JSON.parse(String(init.body))).toEqual({
      capability: "calendar",
      operation: "listBookings",
      input: { limit: 10, status: "upcoming" },
    })
    expect(result.bookings[0]?.uid).toBe("bk_1")
  })

  it("creates a booking with the runtime attendee shape", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      envelope("createBooking", {
        id: "1",
        uid: "bk_2",
        start: "2026-10-02T09:00:00Z",
        status: "accepted",
        attendeeEmail: "ada@example.com",
      }),
    )
    vi.stubGlobal("fetch", fetchMock)

    const result = await client().calendar.createBooking({
      start: "2026-10-02T09:00:00Z",
      eventTypeId: 42,
      attendee: { name: "Ada Lovelace", email: "ada@example.com", timeZone: "Europe/London" },
    })

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(JSON.parse(String(init.body))).toEqual({
      capability: "calendar",
      operation: "createBooking",
      input: {
        start: "2026-10-02T09:00:00Z",
        eventTypeId: 42,
        attendee: { name: "Ada Lovelace", email: "ada@example.com", timeZone: "Europe/London" },
      },
    })
    expect(result.uid).toBe("bk_2")
  })

  it("rejects a booking without a parseable start or attendee", async () => {
    const atai = client()
    await expect(
      atai.calendar.createBooking({
        start: "not-a-date",
        attendee: { name: "Ada", email: "ada@example.com" },
      }),
    ).rejects.toBeInstanceOf(AtaiError)
    await expect(
      atai.calendar.createBooking({
        start: "2026-10-02T09:00:00Z",
        attendee: { name: "", email: "ada@example.com" },
      }),
    ).rejects.toBeInstanceOf(AtaiError)
  })
})
