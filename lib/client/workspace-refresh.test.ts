import { describe, expect, it } from "vitest"

import {
  WORKSPACE_REFRESH_COOLDOWN_MS,
  clearRefreshCooldown,
  formatRefreshRemaining,
  readRefreshCooldown,
  refreshCooldownKey,
  writeRefreshCooldown,
} from "./workspace-refresh"

function memoryStorage(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial))
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
    values,
  }
}

describe("workspace refresh cooldown", () => {
  it("is three minutes", () => {
    expect(WORKSPACE_REFRESH_COOLDOWN_MS).toBe(180_000)
  })

  it("scopes the key to the signed-in account", () => {
    expect(refreshCooldownKey("u1")).not.toBe(refreshCooldownKey("u2"))
    expect(refreshCooldownKey(null)).toBe(refreshCooldownKey("anonymous"))
  })

  it("returns the remaining time and clears an expired value", () => {
    const storage = memoryStorage()
    const key = refreshCooldownKey("u1")
    writeRefreshCooldown(storage, key, 10_000)

    expect(readRefreshCooldown(storage, key, 7_000)).toBe(3_000)
    expect(readRefreshCooldown(storage, key, 10_001)).toBe(0)
    expect(storage.values.has(key)).toBe(false)
  })

  it("treats a malformed value as no cooldown", () => {
    const storage = memoryStorage({ [refreshCooldownKey("u1")]: "not-a-date" })
    expect(readRefreshCooldown(storage, refreshCooldownKey("u1"), 1)).toBe(0)
  })

  it("formats the countdown as minutes and seconds", () => {
    expect(formatRefreshRemaining(180_000)).toBe("3:00")
    expect(formatRefreshRemaining(59_001)).toBe("1:00")
    expect(formatRefreshRemaining(0)).toBe("0:00")
  })

  it("clears a key on request", () => {
    const storage = memoryStorage()
    const key = refreshCooldownKey("u1")
    writeRefreshCooldown(storage, key, 10_000)
    clearRefreshCooldown(storage, key)
    expect(storage.values.has(key)).toBe(false)
  })
})
