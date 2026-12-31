import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const { mockVisitorCookie, mockCookies } = vi.hoisted(() => ({
  mockVisitorCookie: vi.fn(() => undefined as string | undefined),
  mockCookies: vi.fn(),
}))

vi.mock("next/headers", () => ({ cookies: mockCookies }))

import {
  isAtaiConfigured,
  probeAtaiConnection,
  trackAtaiPurchase,
  trackAtaiSignup,
} from "./analytics"

const fetchMock = vi.fn()

/** A cookie jar holding only the visitor id, like a real request's jar. */
function cookieJar() {
  return {
    get: (name: string) => {
      const value = name === "atai_vid" ? mockVisitorCookie() : undefined
      return value === undefined ? undefined : { name, value }
    },
  }
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock)
  fetchMock.mockReset()
  fetchMock.mockResolvedValue(new Response("{}", { status: 200 }))
  mockVisitorCookie.mockReset()
  mockVisitorCookie.mockImplementation(() => undefined)
  mockCookies.mockReset()
  mockCookies.mockImplementation(async () => cookieJar())
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe("Atai analytics", () => {
  it("is a no-op without a runtime key", async () => {
    vi.stubEnv("ATAI_API_KEY", "")
    expect(isAtaiConfigured()).toBe(false)
    await probeAtaiConnection()
    await trackAtaiSignup("u1")
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("sends the connection handshake as an authenticated GET", async () => {
    vi.stubEnv("ATAI_API_KEY", "atai_test_key")
    await probeAtaiConnection()
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe("https://atai.ink/api/runtime/v1/health")
    expect(init.method).toBe("GET")
    expect(init.headers.authorization).toBe("Bearer atai_test_key")
  })

  it("posts a track event with capability and operation", async () => {
    vi.stubEnv("ATAI_API_KEY", "atai_test_key")
    await trackAtaiSignup("u1")
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe("https://atai.ink/api/runtime/v1")
    const body = JSON.parse(init.body)
    expect(body).toMatchObject({ capability: "analytics", operation: "track" })
    expect(body.input.events[0]).toMatchObject({ name: "signup", kind: "conversion", userId: "u1" })
  })

  it("joins a conversion to the browser visit through the visitor cookie", async () => {
    vi.stubEnv("ATAI_API_KEY", "atai_test_key")
    mockVisitorCookie.mockImplementation(() => encodeURIComponent("vid_abc-123"))
    await trackAtaiSignup("u1")
    const body = JSON.parse(fetchMock.mock.calls[0][1].body)
    expect(body.input.events[0]).toMatchObject({ userId: "u1", visitorId: "vid_abc-123" })
  })

  it("drops a visitor id that is not an opaque token", async () => {
    vi.stubEnv("ATAI_API_KEY", "atai_test_key")
    mockVisitorCookie.mockImplementation(() => "not a visitor id; drop me")
    await trackAtaiSignup("u1")
    const body = JSON.parse(fetchMock.mock.calls[0][1].body)
    expect(body.input.events[0].visitorId).toBeUndefined()
  })

  it("tracks without a visitor id outside a request scope", async () => {
    vi.stubEnv("ATAI_API_KEY", "atai_test_key")
    mockCookies.mockImplementation(async () => {
      throw new Error("cookies was called outside a request scope")
    })
    await expect(trackAtaiSignup("u1")).resolves.toBeUndefined()
    const body = JSON.parse(fetchMock.mock.calls[0][1].body)
    expect(body.input.events[0]).toMatchObject({ name: "signup", userId: "u1" })
    expect(body.input.events[0].visitorId).toBeUndefined()
  })

  it("converts minor units to major units for revenue", async () => {
    vi.stubEnv("ATAI_API_KEY", "atai_test_key")
    await trackAtaiPurchase({ userId: "u1", amountMinor: 4900, currency: "USD" })
    const body = JSON.parse(fetchMock.mock.calls[0][1].body)
    expect(body.input.events[0].revenue).toEqual({ amount: 49, currency: "USD" })
  })

  it("never throws when the request fails", async () => {
    vi.stubEnv("ATAI_API_KEY", "atai_test_key")
    fetchMock.mockRejectedValueOnce(new Error("network down"))
    await expect(probeAtaiConnection()).resolves.toBeUndefined()
  })
})
