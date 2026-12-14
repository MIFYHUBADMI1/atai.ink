import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import * as fc from "fast-check"
import { NextResponse } from "next/server"

vi.mock("server-only", () => ({}))

const { mockHeaderGet } = vi.hoisted(() => ({
  mockHeaderGet: vi.fn(() => null as string | null),
}))

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({
    set: vi.fn(),
    get: vi.fn(),
    getAll: vi.fn(() => []),
    delete: vi.fn(),
  })),
  headers: vi.fn(async () => ({ get: mockHeaderGet })),
}))

import { setSessionCookie, clearSessionCookie } from "../session"
import { applySessionCookieHeaders } from "../session-cookie"

function requestFrom(opts: { host?: string; proto?: string | null } = {}) {
  mockHeaderGet.mockImplementation((name: string) => {
    if (name === "host") return opts.host ?? "localhost:3000"
    if (name === "x-forwarded-proto") return opts.proto ?? null
    return null
  })
}

function restoreHeaderMock() {
  mockHeaderGet.mockReset()
  mockHeaderGet.mockImplementation(() => null)
}

function attributes(header: string): Record<string, string> {
  const [, ...parts] = header.split(";")
  return Object.fromEntries(parts.map((part) => {
    const [key, ...rest] = part.trim().split("=")
    return [key.toLowerCase(), rest.join("=")]
  }))
}

function valueOf(header: string): string {
  return header.split(";")[0]?.split("=").slice(1).join("=") ?? ""
}

function secure(headers: string[]): boolean {
  return headers.some((header) => attributes(header).secure !== undefined)
}

describe("setSessionCookie — secure follows the request origin", () => {
  const originalEnv = process.env.NEXT_PUBLIC_APP_URL

  afterEach(() => {
    restoreHeaderMock()
    if (originalEnv === undefined) delete process.env.NEXT_PUBLIC_APP_URL
    else process.env.NEXT_PUBLIC_APP_URL = originalEnv
  })

  it("TC-1: http localhost URL does not set Secure", async () => {
    process.env.NEXT_PUBLIC_APP_URL = "http://localhost:3000"
    expect(secure(await setSessionCookie("test-token"))).toBe(false)
  })

  it("TC-2: missing URL on localhost does not set Secure", async () => {
    delete process.env.NEXT_PUBLIC_APP_URL
    expect(secure(await setSessionCookie("test-token"))).toBe(false)
  })

  it("TC-3: empty URL on localhost does not set Secure", async () => {
    process.env.NEXT_PUBLIC_APP_URL = ""
    expect(secure(await setSessionCookie("test-token"))).toBe(false)
  })

  it("PBT: no non-https origin gets a Secure cookie", async () => {
    const httpUrlArb = fc.oneof(
      fc.domain().map((d) => `http://${d}`),
      fc.integer({ min: 1024, max: 65535 }).map((p) => `http://localhost:${p}`),
      fc.constant(""),
      fc.constant("http://localhost:3000"),
      fc.constant("http://127.0.0.1:3000"),
    )

    await fc.assert(
      fc.asyncProperty(httpUrlArb, async (appUrl) => {
        process.env.NEXT_PUBLIC_APP_URL = appUrl
        return secure(await setSessionCookie("tok")) === false
      }),
      { numRuns: 50 },
    )
  })
})

describe("setSessionCookie — scope follows the request origin", () => {
  const originalEnv = process.env.NEXT_PUBLIC_APP_URL

  beforeEach(() => {
    restoreHeaderMock()
    process.env.NEXT_PUBLIC_APP_URL = "https://atai.ink"
  })

  afterEach(() => {
    if (originalEnv === undefined) delete process.env.NEXT_PUBLIC_APP_URL
    else process.env.NEXT_PUBLIC_APP_URL = originalEnv
    restoreHeaderMock()
  })

  it("localhost + production canonical URL ⇒ host-only, non-secure cookie", async () => {
    requestFrom({ host: "localhost:3000" })
    const headers = await setSessionCookie("tok")
    const set = headers.find((h) => valueOf(h) === "tok")!
    expect(attributes(set).domain).toBeUndefined()
    expect(attributes(set).secure).toBeUndefined()
    expect(attributes(set).httponly).toBeDefined()
    expect(attributes(set).samesite).toBe("Lax")
    expect(attributes(set).path).toBe("/")
    expect(attributes(set)["max-age"]).toBe(String(30 * 24 * 60 * 60))
  })

  it("127.0.0.1 is local too", async () => {
    requestFrom({ host: "127.0.0.1:3000" })
    const headers = await setSessionCookie("tok")
    const set = headers.find((h) => valueOf(h) === "tok")!
    expect(attributes(set).domain).toBeUndefined()
    expect(attributes(set).secure).toBeUndefined()
  })

  it("a real atai.ink request keeps the shared parent domain and Secure", async () => {
    requestFrom({ host: "mirrorsite.atai.ink", proto: "https" })
    const headers = await setSessionCookie("tok")
    const set = headers.find((h) => valueOf(h) === "tok")!
    expect(attributes(set).domain).toBe(".atai.ink")
    expect(attributes(set).secure).toBeDefined()
  })

  it("the developer portal subdomain also gets the shared domain", async () => {
    requestFrom({ host: "developers.atai.ink", proto: "https" })
    const headers = await setSessionCookie("tok")
    expect(attributes(headers.find((h) => valueOf(h) === "tok")!).domain).toBe(".atai.ink")
  })

  it("a vercel.app preview host stays host-only", async () => {
    requestFrom({ host: "mirrorsite-git-main-atai.vercel.app", proto: "https" })
    const headers = await setSessionCookie("tok")
    const set = headers.find((h) => valueOf(h) === "tok")!
    expect(attributes(set).domain).toBeUndefined()
    expect(attributes(set).secure).toBeDefined()
  })

  it("x-forwarded-proto decides https even without a canonical match", async () => {
    requestFrom({ host: "app.example.com", proto: "https" })
    expect(secure(await setSessionCookie("tok"))).toBe(true)
  })

  it("an http forwarded proto is never upgraded to Secure", async () => {
    requestFrom({ host: "intranet.example.com", proto: "http" })
    expect(secure(await setSessionCookie("tok"))).toBe(false)
  })

  it("no request context falls back to the canonical posture, never a wider domain", async () => {
    mockHeaderGet.mockImplementation(() => null)
    const headers = await setSessionCookie("tok")
    const set = headers.find((h) => valueOf(h) === "tok")!
    expect(attributes(set).domain).toBeUndefined()
    expect(attributes(set).secure).toBeDefined()
  })

  it("setSessionCookie emits a host-only delete, a domain delete, the new value, then clears the demo marker", async () => {
    requestFrom({ host: "mirrorsite.atai.ink", proto: "https" })
    const headers = await setSessionCookie("tok")
    expect(headers).toHaveLength(4)
    expect(valueOf(headers[0]!)).toBe("")
    expect(attributes(headers[0]!).domain).toBeUndefined()
    expect(valueOf(headers[1]!)).toBe("")
    expect(attributes(headers[1]!).domain).toBe(".atai.ink")
    expect(valueOf(headers[2]!)).toBe("tok")
    expect(attributes(headers[2]!).domain).toBe(".atai.ink")
    expect(headers[3]!.startsWith("Atai_demo=")).toBe(true)
    expect(valueOf(headers[3]!)).toBe("")
    expect(attributes(headers[3]!)["max-age"]).toBe("0")
  })

  it("clearSessionCookie deletes both variants and the demo marker", async () => {
    requestFrom({ host: "mirrorsite.atai.ink", proto: "https" })
    const headers = await clearSessionCookie()
    expect(headers).toHaveLength(3)
    expect(headers.every((h) => valueOf(h) === "")).toBe(true)
    expect(attributes(headers[0]!).domain).toBeUndefined()
    expect(attributes(headers[1]!).domain).toBe(".atai.ink")
    expect(headers[2]!.startsWith("Atai_demo=")).toBe(true)
  })

  it("applies all raw Set-Cookie headers to a real NextResponse jar", async () => {
    requestFrom({ host: "mirrorsite.atai.ink", proto: "https" })
    const response = NextResponse.json({ ok: true })
    applySessionCookieHeaders(response, await setSessionCookie("tok"))
    expect(response.headers.getSetCookie()).toHaveLength(4)
  })
})
