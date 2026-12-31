import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
  isAtaiConfigured,
  probeAtaiConnection,
  trackAtaiPurchase,
  trackAtaiSignup,
} from "./analytics"

const fetchMock = vi.fn()

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock)
  fetchMock.mockReset()
  fetchMock.mockResolvedValue(new Response("{}", { status: 200 }))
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
