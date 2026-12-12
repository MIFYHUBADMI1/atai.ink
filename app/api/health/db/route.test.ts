import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { NextRequest } from "next/server"

/**
 * The driver is stubbed so the report can be asserted without a network call:
 * a malformed value throws MongoParseError in the constructor, a well-formed
 * one fails the login with MongoServerError code 18 — the two shapes this
 * endpoint exists to distinguish. The real error shapes are covered by
 * `lib/api/upstream-error.test.ts`.
 */
vi.mock("mongodb", () => {
  class FakeMongoClient {
    constructor(uri: string) {
      if (!/^mongodb(\+srv)?:\/\//.test(uri)) {
        throw Object.assign(
          new Error('Invalid scheme, expected connection string to start with "mongodb://" or "mongodb+srv://"'),
          { name: "MongoParseError" },
        )
      }
    }
    async connect(): Promise<void> {
      throw Object.assign(new Error("Authentication failed."), { name: "MongoServerError", code: 18 })
    }
    async close(): Promise<void> {}
  }
  return { MongoClient: FakeMongoClient }
})

import { GET } from "./route"

const request = (url: string, token?: string) =>
  new NextRequest(url, { headers: token ? { authorization: `Bearer ${token}` } : undefined })

beforeEach(() => {
  vi.stubEnv("CRON_SECRET", "correct-horse")
  vi.stubEnv("MONGODB_URI", "not-a-uri")
})
afterEach(() => vi.unstubAllEnvs())

describe("GET /api/health/db", () => {
  it("is not discoverable without the secret", async () => {
    vi.stubEnv("MONGODB_URI", "mongodb+srv://app:hunter2@cluster0.example.mongodb.net/atai")
    const res = await GET(request("https://atai.ink/api/health/db"))
    expect(res.status).toBe(404)
    // Not even the cluster host leaks to a caller who is not the operator.
    expect(JSON.stringify(await res.json())).not.toContain("cluster0")
  })

  it("rejects a wrong token", async () => {
    const res = await GET(request("https://atai.ink/api/health/db?token=wrong"))
    expect(res.status).toBe(404)
  })

  it("accepts a base64 secret whose + survives the query string", async () => {
    vi.stubEnv("CRON_SECRET", "ab+cd/ef==")
    const res = await GET(request("https://atai.ink/api/health/db?token=ab+cd/ef=="))
    expect(res.status).toBe(200)
  })

  it("stays closed when no secret is configured", async () => {
    vi.stubEnv("CRON_SECRET", "")
    const res = await GET(request("https://atai.ink/api/health/db?token="))
    expect(res.status).toBe(404)
  })

  it("reports an unparseable connection string as a config failure", async () => {
    const res = await GET(request("https://atai.ink/api/health/db?token=correct-horse"))
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.ok).toBe(false)
    expect(body.configured).toBe(true)
    expect(body.reason).toBe("config")
    expect(body.error.name).toBe("MongoParseError")
    expect(body.hint).toMatch(/mongodb\+srv/i)
    expect(JSON.stringify(body)).not.toContain("not-a-uri")
  })

  it("says so when MONGODB_URI is missing", async () => {
    vi.stubEnv("MONGODB_URI", "")
    const body = await (await GET(request("https://atai.ink/api/health/db?token=correct-horse"))).json()
    expect(body.configured).toBe(false)
    expect(body.reason).toBe("config")
    expect(body.hint).toMatch(/not set/i)
  })

  it("names a rejected login and describes the target without echoing the credential", async () => {
    vi.stubEnv("MONGODB_URI", "mongodb+srv://app:hunter2@cluster0.example.mongodb.net/atai?authSource=admin")
    const body = await (await GET(request("https://atai.ink/api/health/db?token=correct-horse"))).json()
    expect(body.ok).toBe(false)
    expect(body.connected).toBe(false)
    expect(body.reason).toBe("auth")
    expect(body.error).toMatchObject({ name: "MongoServerError", code: 18 })
    expect(body.target).toMatchObject({
      host: "cluster0.example.mongodb.net",
      database: "atai",
      authSource: "admin",
    })
    expect(JSON.stringify(body)).not.toContain("hunter2")
  })

  it("warns that a database path without authSource breaks Atlas auth", async () => {
    vi.stubEnv("MONGODB_URI", "mongodb+srv://app:hunter2@cluster0.example.mongodb.net/atai")
    const body = await (await GET(request("https://atai.ink/api/health/db?token=correct-horse"))).json()
    expect(body.warnings.join(" ")).toMatch(/authenticate against "atai"/)
    expect(body.warnings.join(" ")).toMatch(/authSource=admin/)
  })

  it("does not blame authSource or the empty path when there is no database path", async () => {
    vi.stubEnv("MONGODB_URI", "mongodb+srv://app:hunter2@cluster0.example.mongodb.net?compressors=zlib")
    const body = await (await GET(request("https://atai.ink/api/health/db?token=correct-horse"))).json()
    // An empty path is the driver's "test" fallback, which may be exactly right.
    expect(body.warnings).toEqual([])
    expect(body.notes.join(" ")).toMatch(/will use the "test" database/)
    expect(body.notes.join(" ")).toMatch(/defaults to admin/)
  })
})
