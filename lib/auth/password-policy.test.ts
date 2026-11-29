import { createHash } from "node:crypto"
import { describe, expect, it, vi } from "vitest"

import { AppError } from "@/lib/errors"
import { assertPasswordAcceptable, isPasswordBreached } from "./password-policy"

const password = "correct horse battery staple"
const digest = createHash("sha1").update(password, "utf8").digest("hex").toUpperCase()
const prefix = digest.slice(0, 5)
const suffix = digest.slice(5)

function fetchReturning(body: string) {
  return vi.fn(async () => ({ ok: true, text: async () => body })) as unknown as typeof fetch
}

describe("isPasswordBreached", () => {
  it("matches the password's suffix without sending the password itself", async () => {
    const fetchImpl = fetchReturning(`${suffix}:42\r\nAAAAAAAAAAAAAAAAAAAAAAAAAAAAA:0`)

    await expect(isPasswordBreached(password, { fetchImpl })).resolves.toEqual({
      breached: true,
      checked: true,
      occurrences: 42,
    })

    const [url, init] = (fetchImpl as unknown as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(url).toContain(prefix)
    expect(url).not.toContain(suffix)
    expect(init.headers["Add-Padding"]).toBe("true")
  })

  it("ignores padded zero-count entries", async () => {
    const fetchImpl = fetchReturning(`${suffix}:0`)

    await expect(isPasswordBreached(password, { fetchImpl })).resolves.toEqual({
      breached: false,
      checked: true,
      occurrences: 0,
    })
  })

  it("reports not-breached when the suffix is absent", async () => {
    const fetchImpl = fetchReturning("AAAAAAAAAAAAAAAAAAAAAAAAAAAAA:12")

    await expect(isPasswordBreached(password, { fetchImpl })).resolves.toEqual({
      breached: false,
      checked: true,
    })
  })

  it("fails open when the service is unreachable", async () => {
    const fetchImpl = vi.fn(async () => {
      throw new Error("offline")
    }) as unknown as typeof fetch

    await expect(isPasswordBreached(password, { fetchImpl })).resolves.toEqual({
      breached: false,
      checked: false,
    })
  })

  it("fails open on a non-2xx response", async () => {
    const fetchImpl = vi.fn(async () => ({ ok: false, text: async () => "" })) as unknown as typeof fetch

    await expect(isPasswordBreached(password, { fetchImpl })).resolves.toEqual({
      breached: false,
      checked: false,
    })
  })
})

describe("assertPasswordAcceptable", () => {
  it("rejects a short password without calling the breach service", async () => {
    const fetchImpl = vi.fn()

    await expect(
      assertPasswordAcceptable("short", { fetchImpl: fetchImpl as unknown as typeof fetch }),
    ).rejects.toMatchObject({
      code: "VALIDATION",
      status: 422,
    })
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it("rejects a breached password", async () => {
    const fetchImpl = fetchReturning(`${suffix}:99`)

    await expect(assertPasswordAcceptable(password, { fetchImpl })).rejects.toBeInstanceOf(AppError)
    await expect(assertPasswordAcceptable(password, { fetchImpl })).rejects.toThrow(/data breach/i)
  })

  it("accepts a long password that is not in the breach list", async () => {
    const fetchImpl = fetchReturning("AAAAAAAAAAAAAAAAAAAAAAAAAAAAA:12")

    await expect(assertPasswordAcceptable(password, { fetchImpl })).resolves.toBeUndefined()
  })

  it("accepts a long password when the breach service is down", async () => {
    const fetchImpl = vi.fn(async () => {
      throw new Error("offline")
    }) as unknown as typeof fetch

    await expect(assertPasswordAcceptable(password, { fetchImpl })).resolves.toBeUndefined()
  })

  it("rejects a password over the maximum length", async () => {
    const fetchImpl = vi.fn()

    await expect(
      assertPasswordAcceptable("a".repeat(1025), { fetchImpl: fetchImpl as unknown as typeof fetch }),
    ).rejects.toMatchObject({
      code: "VALIDATION",
    })
    expect(fetchImpl).not.toHaveBeenCalled()
  })
})
