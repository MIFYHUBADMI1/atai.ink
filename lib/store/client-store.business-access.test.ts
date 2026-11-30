import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { useClientStore } from "./client-store"

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } })
}

function accessResponse(enabled: boolean) {
  return jsonResponse({ ok: true, data: { enabled, reason: enabled ? "owner" : "off" } })
}

describe("client store business access", () => {
  beforeEach(() => {
    useClientStore.getState().clearAll()
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    useClientStore.getState().clearAll()
  })

  it("reuses a fresh answer instead of querying again", async () => {
    const fetch = vi.fn(async () => accessResponse(true))
    vi.stubGlobal("fetch", fetch)

    await useClientStore.getState().fetchBusinessAccess()
    await useClientStore.getState().fetchBusinessAccess()

    expect(fetch).toHaveBeenCalledTimes(1)
    expect(useClientStore.getState().businessAccessEnabled).toBe(true)
  })

  it("forces a fresh read from the update button", async () => {
    const fetch = vi.fn(async () => accessResponse(true))
    vi.stubGlobal("fetch", fetch)

    await useClientStore.getState().fetchBusinessAccess()
    await useClientStore.getState().invalidateBusinessAccess()

    expect(fetch).toHaveBeenCalledTimes(2)
  })

  it("re-reads once the cached answer is older than five minutes", async () => {
    vi.useFakeTimers()
    const fetch = vi.fn(async () => accessResponse(true))
    vi.stubGlobal("fetch", fetch)

    await useClientStore.getState().fetchBusinessAccess()
    vi.advanceTimersByTime(300_001)
    await useClientStore.getState().fetchBusinessAccess()

    expect(fetch).toHaveBeenCalledTimes(2)
  })

  it("turns access off when the session is no longer authorised", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse({ ok: false, error: { code: "UNAUTHORIZED" } }, 401)))
    useClientStore.setState({ businessAccessEnabled: true, businessAccessFetchedAt: Date.now() })

    await useClientStore.getState().fetchBusinessAccess({ force: true })

    expect(useClientStore.getState().businessAccessEnabled).toBe(false)
    expect(useClientStore.getState().businessAccessError).toBeTruthy()
  })

  it("drops access when user-scoped data is cleared", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => accessResponse(true)))
    await useClientStore.getState().fetchBusinessAccess()

    useClientStore.getState().clearUserScopedData()

    expect(useClientStore.getState().businessAccessEnabled).toBeNull()
    expect(useClientStore.getState().businessAccessFetchedAt).toBeNull()
  })
})
