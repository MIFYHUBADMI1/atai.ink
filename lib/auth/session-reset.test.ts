import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const mutate = vi.hoisted(() => vi.fn(async () => undefined))
vi.mock("swr", () => ({ mutate }))

import { useClientStore } from "@/lib/store/client-store"
import { AUTH_EVENT_KEY } from "./session-storage"
import { finishSignIn, resetClientSession } from "./session-reset"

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
})
