import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { useClientStore } from "./client-store"

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } })
}

function businessesResponse(id = "b1") {
  return jsonResponse({
    ok: true,
    data: { businesses: [{ id, name: "One", status: "draft", createdAt: 1, updatedAt: 1 }] },
  })
}

describe("client store businesses list", () => {
  beforeEach(() => {
    useClientStore.getState().clearAll()
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    useClientStore.getState().clearAll()
  })

  it("reuses a fresh list instead of querying again when the dashboard mounts", async () => {
    const fetch = vi.fn(async () => businessesResponse())
    vi.stubGlobal("fetch", fetch)

    await useClientStore.getState().fetchBusinesses()
    await useClientStore.getState().fetchBusinesses()

    expect(fetch).toHaveBeenCalledTimes(1)
    expect(useClientStore.getState().businesses.map((b) => b.id)).toEqual(["b1"])
  })

  it("forces a fresh read after a mutation or the update button", async () => {
    const fetch = vi.fn(async () => businessesResponse())
    vi.stubGlobal("fetch", fetch)

    await useClientStore.getState().fetchBusinesses()
    await useClientStore.getState().invalidateBusinesses()

    expect(fetch).toHaveBeenCalledTimes(2)
  })

  it("waits for a pre-mutation read before forcing the fresh one", async () => {
    let resolveFirst!: (response: Response) => void
    const fetch = vi
      .fn()
      .mockImplementationOnce(() => new Promise<Response>((done) => { resolveFirst = done }))
      .mockImplementationOnce(async () => businessesResponse("b2"))
    vi.stubGlobal("fetch", fetch)

    const first = useClientStore.getState().fetchBusinesses()
    const invalidation = useClientStore.getState().invalidateBusinesses()
    resolveFirst(businessesResponse("b1"))
    await Promise.all([first, invalidation])

    expect(fetch).toHaveBeenCalledTimes(2)
    expect(useClientStore.getState().businesses.map((b) => b.id)).toEqual(["b2"])
  })

  it("clears the list when the session is no longer authorised", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse({ ok: false, error: { code: "UNAUTHORIZED" } }, 401)))
    useClientStore.setState({
      businesses: [{ id: "b1", name: "One", status: "draft", createdAt: 1, updatedAt: 1 }],
      businessesFetchedAt: Date.now(),
    })

    await useClientStore.getState().fetchBusinesses({ force: true })

    expect(useClientStore.getState().businesses).toEqual([])
    expect(useClientStore.getState().businessesError).toBeTruthy()
  })

  it("shares one request between simultaneous readers", async () => {
    let resolve!: (response: Response) => void
    const fetch = vi.fn(() => new Promise<Response>((done) => { resolve = done }))
    vi.stubGlobal("fetch", fetch)

    const first = useClientStore.getState().fetchBusinesses()
    const second = useClientStore.getState().fetchBusinesses()
    resolve(businessesResponse())
    await Promise.all([first, second])

    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it("re-reads once the cached list is older than three minutes", async () => {
    vi.useFakeTimers()
    const fetch = vi.fn(async () => businessesResponse())
    vi.stubGlobal("fetch", fetch)

    await useClientStore.getState().fetchBusinesses()
    vi.advanceTimersByTime(180_001)
    await useClientStore.getState().fetchBusinesses()

    expect(fetch).toHaveBeenCalledTimes(2)
  })

  it("drops the list when user-scoped data is cleared", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => businessesResponse()))
    await useClientStore.getState().fetchBusinesses()

    useClientStore.getState().clearUserScopedData()

    expect(useClientStore.getState().businesses).toEqual([])
    expect(useClientStore.getState().businessesFetchedAt).toBeNull()
  })
})
