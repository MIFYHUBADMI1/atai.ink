import "server-only"
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest"
import { ProviderExecutionError } from "@/lib/runtime/router/adapter"
import type { ProviderExecutionRequest } from "@/runtime/contracts/router"
import { CALENDAR_ATTRIBUTION_KEYS, toListBookingsResult, toCalComCreateBooking } from "./mapper"

vi.mock("server-only", () => ({}))

const request = {
  auth: {
    apiKeyId: "key_1",
    userId: "user_1",
    projectId: "proj_1",
    environment: "development",
    scopes: [],
  },
  requestId: "rtreq_test",
  request: { capability: "calendar", operation: "createBooking", input: {} },
} as ProviderExecutionRequest

const ownMetadata = { [CALENDAR_ATTRIBUTION_KEYS.projectId]: "proj_1" }

describe("calcom mapper — listBookings response shapes", () => {
  it("accepts the current v2 shape where data is a direct array", () => {
    const result = toListBookingsResult({
      status: "success",
      data: [
        { id: 7, uid: "abc123", title: "Sync", start: "2026-10-30T09:00:00.000Z", end: "2026-10-30T09:30:00.000Z", status: "accepted", metadata: ownMetadata, attendee: { email: "a@b.c", name: "A B" } },
        { uid: "def456", start: "2026-11-01T10:00:00.000Z", metadata: ownMetadata },
      ],
    }, "proj_1")
    expect(result.data.bookings).toHaveLength(2)
    expect(result.data.bookings[0]).toMatchObject({ id: "7", uid: "abc123", attendeeEmail: "a@b.c" })
    expect(result.data.bookings[1]).toMatchObject({ id: "def456", uid: "def456" })
  })

  it("still accepts the legacy nested data.bookings shape", () => {
    const result = toListBookingsResult({
      status: "success",
      data: { bookings: [{ uid: "u1", start: "2026-10-30T09:00:00.000Z", metadata: ownMetadata }] },
    }, "proj_1")
    expect(result.data.bookings.map((b) => b.uid)).toEqual(["u1"])
  })

  it("hides bookings the runtime did not stamp for this project", () => {
    const result = toListBookingsResult({
      data: [
        { uid: "other-project", start: "2026-10-30T09:00:00.000Z", metadata: { [CALENDAR_ATTRIBUTION_KEYS.projectId]: "proj_2" } },
        { uid: "unscoped", start: "2026-10-30T09:00:00.000Z" },
        { uid: "ours", start: "2026-10-30T09:00:00.000Z", metadata: ownMetadata },
      ],
    }, "proj_1")
    expect(result.data.bookings.map((b) => b.uid)).toEqual(["ours"])
  })

  it("skips bookings without uid or start instead of fabricating fields", () => {
    const result = toListBookingsResult({
      data: [
        { start: "2026-10-30T09:00:00.000Z", metadata: ownMetadata },
        { uid: "no-start", metadata: ownMetadata },
        { uid: "ok", start: "2026-10-30T09:00:00.000Z", metadata: ownMetadata },
      ],
    }, "proj_1")
    expect(result.data.bookings.map((b) => b.uid)).toEqual(["ok"])
  })

  it("never exposes a provider video URL as the location", () => {
    const result = toListBookingsResult({
      data: [
        {
          uid: "video",
          start: "2026-10-30T09:00:00.000Z",
          metadata: ownMetadata,
          location: "https://app.cal.com/video/abc123",
        },
      ],
    }, "proj_1")
    expect(result.data.bookings[0].location).toBe("Video call")
  })

  it("fails normalized when neither data nor data.bookings is an array", () => {
    expect(() => toListBookingsResult({ status: "success" }, "proj_1")).toThrowError(ProviderExecutionError)
    expect(() => toListBookingsResult({ data: { other: true } as never }, "proj_1")).toThrowError(ProviderExecutionError)
  })
})

describe("calcom mapper — createBooking event type resolution", () => {
  const original = process.env.CALCOM_DEFAULT_EVENT_TYPE_ID

  beforeEach(() => {
    delete process.env.CALCOM_DEFAULT_EVENT_TYPE_ID
  })
  afterEach(() => {
    if (original === undefined) delete process.env.CALCOM_DEFAULT_EVENT_TYPE_ID
    else process.env.CALCOM_DEFAULT_EVENT_TYPE_ID = original
  })

  it("prefers the caller-supplied eventTypeId", () => {
    const { body } = toCalComCreateBooking({
      start: "2026-11-02T09:00:00Z",
      eventTypeId: 42,
      attendee: { name: "Ada", email: "ada@example.com" },
    }, request)
    expect(body.eventTypeId).toBe(42)
  })

  it("falls back to the server-configured default", () => {
    process.env.CALCOM_DEFAULT_EVENT_TYPE_ID = "17"
    const { body } = toCalComCreateBooking({
      start: "2026-11-02T09:00:00Z",
      attendee: { name: "Ada", email: "ada@example.com" },
    }, request)
    expect(body.eventTypeId).toBe(17)
  })

  it("stamps the trusted project identity and stringifies caller metadata", () => {
    const { body } = toCalComCreateBooking({
      start: "2026-11-02T09:00:00Z",
      eventTypeId: 42,
      attendee: { name: "Ada", email: "ada@example.com" },
      metadata: { seat: 2, vip: true },
    }, request)
    expect(body.metadata).toMatchObject({
      seat: "2",
      vip: "true",
      [CALENDAR_ATTRIBUTION_KEYS.projectId]: "proj_1",
      [CALENDAR_ATTRIBUTION_KEYS.apiKeyId]: "key_1",
      [CALENDAR_ATTRIBUTION_KEYS.environment]: "development",
    })
  })

  it("refuses caller metadata that tries to claim runtime attribution", () => {
    expect(() =>
      toCalComCreateBooking({
        start: "2026-11-02T09:00:00Z",
        eventTypeId: 42,
        attendee: { name: "Ada", email: "ada@example.com" },
        metadata: { [CALENDAR_ATTRIBUTION_KEYS.projectId]: "proj_2" },
      }, request),
    ).toThrowError(ProviderExecutionError)
  })

  it("fails with a config hint when neither is available", () => {
    delete process.env.CALCOM_DEFAULT_EVENT_TYPE_ID
    let caught: unknown
    try {
      toCalComCreateBooking({
        start: "2026-11-02T09:00:00Z",
        attendee: { name: "Ada", email: "ada@example.com" },
      }, request)
      expect.unreachable("expected toCalComCreateBooking to throw")
    } catch (error) {
      caught = error
    }
    expect(caught).toBeInstanceOf(ProviderExecutionError)
    expect((caught as ProviderExecutionError).detail).toMatch(/CALCOM_DEFAULT_EVENT_TYPE_ID/)
  })
})
