import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const mutate = vi.hoisted(() => vi.fn(async () => undefined))
vi.mock("swr", () => ({ mutate }))

import { useClientStore } from "@/lib/store/client-store"
import { AUTH_EVENT_KEY } from "./session-storage"
import { finishSignIn, resetClientSession, signOutClient } from "./session-reset"

function memoryStorage() {
  const values = new Map<string, string>()
  return {
    values,
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value) },
    removeItem: (key: string) => { values.delete(key) },
    clear: () => { values.clear() },
  }
}

describe("client session reset", () => {
  let local: ReturnType<typeof memoryStorage>
  let session: ReturnType<typeof memoryStorage>
  let replace: ReturnType<typeof vi.fn>

  beforeEach(() => {
    local = memoryStorage()
    session = memoryStorage()
    replace = vi.fn()
    vi.stubGlobal("window", Object.assign(new EventTarget(), { location: { replace } }))
    vi.stubGlobal("localStorage", local)
    vi.stubGlobal("sessionStorage", session)
    useClientStore.getState().clearAll()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    useClientStore.getState().clearAll()
    mutate.mockClear()
  })

  it("clears Zustand, SWR and browser storage, then broadcasts logout", async () => {
    useClientStore.setState({ projects: [{ id: "p1" } as never] })
    local.setItem("draft", "{}")
    session.setItem("atai:pending-start", "{}")

    await resetClientSession({ clearStorage: true, broadcast: "signed-out" })

    expect(useClientStore.getState().projects).toEqual([])
    expect(mutate).toHaveBeenCalled()
    expect(local.values.size).toBe(1) // only the auth event remains
    expect(session.values.size).toBe(0)
    expect(JSON.parse(local.values.get(AUTH_EVENT_KEY)!)).toMatchObject({ type: "signed-out" })
  })

  it("uses a full document navigation after sign-in", async () => {
    await finishSignIn("/dashboard")
    expect(replace).toHaveBeenCalledWith("/dashboard")
  })

  it("always clears the previous account's storage on sign-in, even when the caller passes false", async () => {
    local.setItem("draft", "old-account")
    session.setItem("atai:pending-start", "old-account")

    await finishSignIn("/dashboard", { clearStorage: false })

    expect(local.values.size).toBe(1) // only the auth event remains
    expect(session.values.size).toBe(0)
  })

  it("never navigates to a cross-origin destination after sign-in", async () => {
    await finishSignIn("/\n//evil.example/")
    expect(replace).toHaveBeenCalledWith("/dashboard")
  })

  it("does not pretend a failed logout succeeded", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ ok: false, error: { message: "down" } }), { status: 500 }))
    vi.stubGlobal("fetch", fetchMock)
    local.setItem("draft", "keep-me")

    await expect(signOutClient()).rejects.toThrow("down")
    expect(local.values.get("draft")).toBe("keep-me")
    expect(replace).not.toHaveBeenCalled()
  })

  it("clears local state when the server says the session already expired", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ ok: false, error: { code: "UNAUTHORIZED" } }), { status: 401 }))
    vi.stubGlobal("fetch", fetchMock)
    local.setItem("draft", "old-account")

    await signOutClient()

    expect(local.values.size).toBe(1)
    expect(replace).toHaveBeenCalledWith("/login")
  })

  it("signs out through the server before clearing storage and navigating", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ ok: true, data: {} }), { status: 200 }))
    vi.stubGlobal("fetch", fetchMock)
    local.setItem("draft", "old-account")

    await signOutClient()

    expect(fetchMock).toHaveBeenCalledWith("/api/auth/logout", expect.objectContaining({ method: "POST" }))
    expect(local.values.size).toBe(1)
    expect(replace).toHaveBeenCalledWith("/login")
  })
})
