import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type { BusinessSnapshot } from "@/lib/connected-business/snapshot"
import { useClientStore } from "./client-store"

function snapshot(id: string): BusinessSnapshot {
  return {
    business: { id, name: "Acme", status: "active" } as BusinessSnapshot["business"],
    applications: [],
    archivedApplications: [],
    members: [],
    builder: null,
  }
}

function jsonResponse(body: unknown) {
  return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } })
}

describe("client store business slice", () => {
  beforeEach(() => {
    useClientStore.getState().clearAll()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    useClientStore.getState().clearAll()
  })

  it("dedupes concurrent snapshot reads and hydrates one business", async () => {
    let resolve!: (response: Response) => void
    const fetchMock = vi.fn(() => new Promise<Response>((done) => { resolve = done }))
    vi.stubGlobal("fetch", fetchMock)

    const first = useClientStore.getState().fetchBusiness("biz_1", { force: true })
    const second = useClientStore.getState().fetchBusiness("biz_1")
    expect(fetchMock).toHaveBeenCalledTimes(1)

    resolve(jsonResponse({ ok: true, data: snapshot("biz_1") }))
    await Promise.all([first, second])

    expect(useClientStore.getState().business?.id).toBe("biz_1")
    expect(useClientStore.getState().businessLoading).toBe(false)
    expect(useClientStore.getState().businessError).toBeNull()
  })

  it("keeps the previous business when a refresh fails", async () => {
    useClientStore.getState().hydrateBusiness("biz_1", snapshot("biz_1"))
    vi.stubGlobal("fetch", vi.fn(async () => new Response("no", { status: 503 })))

    await useClientStore.getState().fetchBusiness("biz_1", { force: true })

    expect(useClientStore.getState().business?.id).toBe("biz_1")
    expect(useClientStore.getState().businessError).toBeTruthy()
  })

  it("clears cached business data when access is revoked", async () => {
    useClientStore.getState().hydrateBusiness("biz_1", snapshot("biz_1"))
    vi.stubGlobal("fetch", vi.fn(async () => new Response("no", { status: 404 })))

    await useClientStore.getState().fetchBusiness("biz_1", { force: true })

    expect(useClientStore.getState().business).toBeNull()
    expect(useClientStore.getState().businessApplications).toEqual([])
    expect(useClientStore.getState().businessError).toBeTruthy()
  })

  it("does not hydrate a business after the session is cleared", async () => {
    let resolve!: (response: Response) => void
    vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>((done) => { resolve = done })))

    const pending = useClientStore.getState().fetchBusiness("biz_1", { force: true })
    useClientStore.getState().clearAll()
    resolve(jsonResponse({ ok: true, data: snapshot("biz_1") }))
    await pending

    expect(useClientStore.getState().business).toBeNull()
  })

  it("does not carry one business builder into another business", () => {
    const builder = { businessId: "biz_1", priorities: [], connections: [], tasks: [] } as unknown as Parameters<
      ReturnType<typeof useClientStore.getState>["setBusinessBuilder"]
    >[1]
    useClientStore.getState().hydrateBusiness("biz_1", { ...snapshot("biz_1"), builder })
    useClientStore.getState().hydrateBusiness("biz_2", { ...snapshot("biz_2"), builder: undefined })

    expect(useClientStore.getState().business?.id).toBe("biz_2")
    expect(useClientStore.getState().businessBuilder).toBeNull()
  })

  it("only lets the active business update its builder cache", () => {
    useClientStore.getState().hydrateBusiness("biz_1", snapshot("biz_1"))
    const builder = { businessId: "biz_1", priorities: [], connections: [], tasks: [] } as unknown as Parameters<
      ReturnType<typeof useClientStore.getState>["setBusinessBuilder"]
    >[1]

    useClientStore.getState().setBusinessBuilder("biz_2", builder)
    expect(useClientStore.getState().businessBuilder).toBeNull()

    useClientStore.getState().setBusinessBuilder("biz_1", builder)
    expect(useClientStore.getState().businessBuilder).toBe(builder)
  })
})
