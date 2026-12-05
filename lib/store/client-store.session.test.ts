import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type { SessionInfo } from "@/lib/client/api"
import { useClientStore } from "./client-store"

function session(userId: string): SessionInfo {
  return {
    userId,
    user: {
      id: userId,
      email: `${userId}@example.com`,
      name: userId,
      authProvider: "password",
      emailVerified: true,
      credits: 10,
      createdAt: 1,
    },
    credits: { balance: 10, reserved: 0, available: 10, allowance: 0 },
  }
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } })
}

function okSession(userId: string) {
  return jsonResponse({ ok: true, data: session(userId) })
}

describe("client store session isolation", () => {
  beforeEach(() => {
    useClientStore.getState().clearAll()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    useClientStore.getState().clearAll()
  })

  it("drops user-scoped data when /api/me resolves for a different account", async () => {
    useClientStore.setState({
      session: session("account_a"),
      projects: [{ id: "project_a", name: "A" } as never],
      businesses: [{ id: "biz_a", name: "A", status: "draft", createdAt: 1, updatedAt: 1 }],
      businessId: "biz_a",
      business: { id: "biz_a", name: "A" } as never,
    })
    vi.stubGlobal("fetch", vi.fn(async () => okSession("account_b")))

    await useClientStore.getState().fetchSession()

    expect(useClientStore.getState().session?.userId).toBe("account_b")
    expect(useClientStore.getState().projects).toEqual([])
    expect(useClientStore.getState().businesses).toEqual([])
    expect(useClientStore.getState().business).toBeNull()
  })

  it("bumps the data epoch whenever user-scoped data is cleared", () => {
    const before = useClientStore.getState().dataEpoch
    useClientStore.getState().clearUserScopedData()
    expect(useClientStore.getState().dataEpoch).toBe(before + 1)
    useClientStore.getState().clearAll()
    expect(useClientStore.getState().dataEpoch).toBe(before + 2)
  })

  it("ignores a /api/me response that lands after logout", async () => {
    let resolve!: (response: Response) => void
    vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>((done) => { resolve = done })))

    const pending = useClientStore.getState().fetchSession()
    useClientStore.getState().clearAll()
    resolve(okSession("account_a"))
    await pending

    expect(useClientStore.getState().session).toBeNull()
  })

  it("does not mark projects as fetched before the session is known", async () => {
    useClientStore.setState({ session: null, projects: [], projectsFetchedAt: null, projectsLoading: false })
    const fetchMock = vi.fn()
    vi.stubGlobal("fetch", fetchMock)

    await useClientStore.getState().fetchProjects()

    expect(fetchMock).not.toHaveBeenCalled()
    expect(useClientStore.getState().projectsFetchedAt).toBeNull()
  })

  it("ignores a projects response that lands after logout", async () => {
    useClientStore.setState({ session: session("account_a") })
    let resolve!: (response: Response) => void
    vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>((done) => { resolve = done })))

    const pending = useClientStore.getState().fetchProjects()
    useClientStore.getState().clearAll()
    resolve(jsonResponse({ ok: true, data: { projects: [{ id: "project_a", name: "A" }] } }))
    await pending

    expect(useClientStore.getState().projects).toEqual([])
  })

  it("clears the session and user-scoped data on a real 401", async () => {
    useClientStore.setState({
      session: session("account_a"),
      projects: [{ id: "project_a", name: "A" } as never],
      businesses: [{ id: "biz_a", name: "A", status: "draft", createdAt: 1, updatedAt: 1 }],
      businessId: "biz_a",
      business: { id: "biz_a", name: "A" } as never,
    })
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse({ ok: false, error: { code: "UNAUTHORIZED" } }, 401)))

    await useClientStore.getState().fetchSession()

    expect(useClientStore.getState().session).toBeNull()
    expect(useClientStore.getState().projects).toEqual([])
    expect(useClientStore.getState().businesses).toEqual([])
    expect(useClientStore.getState().business).toBeNull()
  })

  it("keeps the refresh timer alive until the last consumer unmounts", () => {
    vi.useFakeTimers()
    try {
      const store = useClientStore.getState()
      store.startSessionRefresh()
      store.startSessionRefresh()
      expect(useClientStore.getState()._sessionTimer).not.toBeNull()
      expect(useClientStore.getState()._sessionTimerRefs).toBe(2)

      store.stopSessionRefresh()
      expect(useClientStore.getState()._sessionTimer).not.toBeNull()
      expect(useClientStore.getState()._sessionTimerRefs).toBe(1)

      store.stopSessionRefresh()
      expect(useClientStore.getState()._sessionTimer).toBeNull()
      expect(useClientStore.getState()._sessionTimerRefs).toBe(0)
    } finally {
      vi.useRealTimers()
    }
  })

  it("does not flash the loading state during a background session refresh", async () => {
    useClientStore.setState({ session: session("account_a"), sessionFetchedAt: Date.now() })
    let resolve!: (response: Response) => void
    vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>((done) => { resolve = done })))

    const pending = useClientStore.getState().fetchSession()
    expect(useClientStore.getState().sessionLoading).toBe(false)

    resolve(okSession("account_a"))
    await pending

    expect(useClientStore.getState().sessionLoading).toBe(false)
    expect(useClientStore.getState().session?.userId).toBe("account_a")
  })

  it("shows loading for the first session fetch", async () => {
    let resolve!: (response: Response) => void
    vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>((done) => { resolve = done })))

    const pending = useClientStore.getState().fetchSession()
    expect(useClientStore.getState().sessionLoading).toBe(true)

    resolve(okSession("account_a"))
    await pending

    expect(useClientStore.getState().sessionLoading).toBe(false)
  })

  it("keeps the session when /api/me times out", async () => {
    useClientStore.setState({ session: session("account_a") })
    vi.stubGlobal("fetch", vi.fn(async () => {
      throw new DOMException("The operation timed out.", "TimeoutError")
    }))

    await useClientStore.getState().fetchSession()

    expect(useClientStore.getState().session?.userId).toBe("account_a")
    expect(useClientStore.getState().sessionError).toBeTruthy()
  })
})
