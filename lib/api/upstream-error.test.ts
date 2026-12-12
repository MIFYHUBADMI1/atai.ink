import { describe, expect, it } from "vitest"
import {
  aiTimeoutUserMessage,
  classifyDatabaseError,
  describeErrorChain,
  isAbortTimeoutError,
  isDatabaseConnectivityError,
  isProviderUnreachableError,
  isTlsClockError,
  providerUnreachableUserMessage,
  tlsClockUserMessage,
} from "@/lib/api/upstream-error"

/** Driver errors are distinguished by NAME, so build them the way the driver does. */
function driverError(name: string, message: string, code?: number): Error {
  return Object.assign(new Error(message), { name, ...(code === undefined ? {} : { code }) })
}

describe("upstream error classification", () => {
  it("detects TLS not-yet-valid as a clock/certificate problem", () => {
    expect(isTlsClockError(new Error("Cannot connect to API: certificate is not yet valid"))).toBe(true)
    expect(isTlsClockError(new Error("Failed after 3 attempts. Last error: AI_APICallError: certificate is not yet valid"))).toBe(
      true,
    )
    expect(isTlsClockError(new Error("rate limited"))).toBe(false)
  })

  it("detects Mongo timeouts as database connectivity", () => {
    expect(
      isDatabaseConnectivityError(new Error("connection <monitor> to 159.41.207.169:27017 timed out")),
    ).toBe(true)
    expect(isTlsClockError(new Error("connection <monitor> to 159.41.207.169:27017 timed out"))).toBe(false)
  })

  it("explains the clock fix without leaking internals", () => {
    expect(tlsClockUserMessage()).toMatch(/clock/i)
    expect(tlsClockUserMessage()).not.toMatch(/openrouter/i)
  })

  it("detects the plan-chat abort timeout without treating Mongo timeouts as AI", () => {
    expect(isAbortTimeoutError(new Error("The operation was aborted due to timeout"))).toBe(true)
    expect(isAbortTimeoutError(new Error("connection <monitor> to 159.41.207.169:27017 timed out"))).toBe(false)
    expect(aiTimeoutUserMessage()).toMatch(/co-founder/i)
  })

  it("detects a provider the socket never reached", () => {
    // Shape emitted by the AI SDK when undici cannot open the connection.
    const connectTimeout = Object.assign(
      new Error("Cannot connect to API: Connect Timeout Error (attempted addresses: 104.18.2.115:443, timeout: 10000ms)"),
      { cause: Object.assign(new Error("Connect Timeout Error"), { code: "UND_ERR_CONNECT_TIMEOUT" }) },
    )
    expect(isProviderUnreachableError(connectTimeout)).toBe(true)
    expect(
      isProviderUnreachableError(
        new Error("Failed after 3 attempts. Last error: AI_APICallError: Cannot connect to API: Connect Timeout Error"),
      ),
    ).toBe(true)
    // OpenRouter relaying a dead model backend is still upstream, not user error.
    expect(isProviderUnreachableError(new Error("Provider returned error"))).toBe(true)
    expect(providerUnreachableUserMessage()).toMatch(/try again/i)
  })

  it("keeps certificate and database failures out of the unreachable bucket", () => {
    expect(isProviderUnreachableError(new Error("Cannot connect to API: certificate is not yet valid"))).toBe(false)
    const mongo = Object.assign(new Error("connect ECONNREFUSED 127.0.0.1:27017"), {
      name: "MongoNetworkError",
      cause: Object.assign(new Error("connect ECONNREFUSED"), { code: "ECONNREFUSED" }),
    })
    expect(isDatabaseConnectivityError(mongo)).toBe(true)
    expect(isProviderUnreachableError(mongo)).toBe(false)
    expect(isProviderUnreachableError(new Error("Invalid model specification"))).toBe(false)
  })

  it("names the offending field inside a rejected 200 response", () => {
    const rejected200 = Object.assign(new Error("Failed to process successful response"), {
      statusCode: 200,
      cause: Object.assign(new TypeError("Expected string, received undefined"), {
        issues: [{ path: ["choices", 0, "message", "content"], message: "Invalid input: expected string" }],
      }),
    })
    const chain = describeErrorChain(rejected200)
    expect(chain[0]).toMatch(/Failed to process successful response status=200/)
    expect(chain.join("\n")).toMatch(/offending: choices\.0\.message\.content/)
  })
})

describe("database failure classification", () => {
  it("treats a rejected login as a database outage, not a generic bug", () => {
    // Shape Atlas returns for a wrong password or a missing authSource.
    const auth = driverError("MongoServerError", "Authentication failed.", 18)
    expect(classifyDatabaseError(auth)).toBe("auth")
    expect(isDatabaseConnectivityError(auth)).toBe(true)
    expect(isProviderUnreachableError(auth)).toBe(false)
  })

  it("recognises a login that works but a user without rights", () => {
    const permission = driverError(
      "MongoServerError",
      "not authorized on atai to execute command { find: \"users\" }",
      13,
    )
    expect(classifyDatabaseError(permission)).toBe("permission")
    expect(isDatabaseConnectivityError(permission)).toBe(true)
  })

  it("separates an unparseable connection string from an unreachable one", () => {
    expect(classifyDatabaseError(driverError("MongoParseError", "URI must include hostname, domain name, and tld"))).toBe(
      "config",
    )
    expect(
      classifyDatabaseError(
        driverError("MongoServerSelectionError", "getaddrinfo ENOTFOUND cluster0.example.net"),
      ),
    ).toBe("dns")
    expect(classifyDatabaseError(driverError("MongoServerSelectionError", "Server selection timed out"))).toBe(
      "network",
    )
    expect(
      classifyDatabaseError(driverError("MongoNetworkError", "unable to verify the first certificate")),
    ).toBe("tls")
  })

  it("leaves a duplicate key to the duplicate-key handler", () => {
    // E11000 is a MongoServerError, but it is the caller's problem — turning it
    // into DATABASE_UNAVAILABLE would hide "email already registered".
    const duplicate = driverError("MongoServerError", "E11000 duplicate key error collection: atai.users", 11000)
    expect(classifyDatabaseError(duplicate)).toBeNull()
    expect(isDatabaseConnectivityError(duplicate)).toBe(false)
  })

  it("does not claim unrelated errors", () => {
    expect(classifyDatabaseError(new Error("boom"))).toBeNull()
    expect(classifyDatabaseError(new TypeError("x is not a function"))).toBeNull()
  })
})
