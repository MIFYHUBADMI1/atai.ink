import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import {
  AUTH_EVENT_KEY,
  LAST_USER_KEY,
  broadcastAuthEvent,
  clearBrowserStorage,
  readLastUserId,
  subscribeAuthEvents,
  writeLastUserId,
} from "./session-storage"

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

describe("browser session storage isolation", () => {
  let local: ReturnType<typeof memoryStorage>
  let session: ReturnType<typeof memoryStorage>

  beforeEach(() => {
    local = memoryStorage()
    session = memoryStorage()
    vi.stubGlobal("window", new EventTarget())
    vi.stubGlobal("localStorage", local)
    vi.stubGlobal("sessionStorage", session)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it("tracks the last signed-in account", () => {
    writeLastUserId("user_a")
    expect(readLastUserId()).toBe("user_a")
    expect(local.values.get(LAST_USER_KEY)).toBe("user_a")

    writeLastUserId(null)
    expect(readLastUserId()).toBeNull()
  })

  it("clears local storage and session storage", async () => {
    local.setItem("atai:pending-start", "{}")
    session.setItem("draft", "{}")

    await clearBrowserStorage()

    expect(local.values.size).toBe(0)
    expect(session.values.size).toBe(0)
  })

  it("deletes every IndexedDB database, not only the known one", async () => {
    const deleted: string[] = []
    vi.stubGlobal("indexedDB", {
      databases: async () => [{ name: "atai-credit-requests" }, { name: "atai-drafts" }],
      deleteDatabase: (name: string) => {
        deleted.push(name)
        const request: { onsuccess?: () => void; onerror?: () => void; onblocked?: () => void } = {}
        queueMicrotask(() => request.onsuccess?.())
        return request
      },
    })

    await clearBrowserStorage()

    expect(deleted.sort()).toEqual(["atai-credit-requests", "atai-drafts"])
  })

  it("broadcasts an auth event to other tabs", () => {
    broadcastAuthEvent("signed-out")
    const raw = local.values.get(AUTH_EVENT_KEY)
    expect(raw).toBeTruthy()
    expect(JSON.parse(raw!)).toMatchObject({ type: "signed-out" })
  })

  it("delivers only valid auth events to the listener", () => {
    const received: string[] = []
    const unsubscribe = subscribeAuthEvents((event) => received.push(event.type))

    const event = (newValue: string) => {
      const next = new Event("storage") as Event & { key: string; newValue: string }
      next.key = AUTH_EVENT_KEY
      next.newValue = newValue
      return next
    }
    window.dispatchEvent(event(JSON.stringify({ type: "signed-in", at: 1, nonce: "n" })))
    window.dispatchEvent(event(JSON.stringify({ type: "not-valid", at: 1, nonce: "n" })))

    expect(received).toEqual(["signed-in"])
    unsubscribe()
  })
})
