import { describe, expect, it } from "vitest"
import { TotalumError, friendlyMessageFor, mapTotalumError } from "./errors"

describe("mapTotalumError", () => {
  it("keeps documented provider codes", () => {
    expect(mapTotalumError(409, "AGENT_RUNNING: build in progress").code).toBe("AGENT_RUNNING")
    expect(mapTotalumError(402, "INSUFFICIENT_CREDITS").code).toBe("INSUFFICIENT_CREDITS")
    expect(mapTotalumError(429, "slow down").code).toBe("RATE_LIMIT_EXCEEDED")
  })

  it("keeps the specific codes that a generic status would hide", () => {
    expect(mapTotalumError(409, "PROJECT_ALREADY_EXISTS").code).toBe("PROJECT_ALREADY_EXISTS")
    expect(mapTotalumError(403, "VCAAS_INSUFFICIENT_CREDITS").code).toBe("VCAAS_INSUFFICIENT_CREDITS")
    expect(mapTotalumError(503, "LAUNCH_PROJECT_ERROR").code).toBe("LAUNCH_PROJECT_ERROR")
  })

  it("carries Retry-After seconds onto the mapped error", () => {
    expect(mapTotalumError(429, "RATE_LIMITED", 7).retryAfterSeconds).toBe(7)
  })

  it("maps an unlabelled 409 to an address conflict", () => {
    expect(mapTotalumError(409, "conflict").code).toBe("PROJECT_ID_UNAVAILABLE")
  })

  it("treats a 5xx as the provider failing, not the founder's request", () => {
    const err = mapTotalumError(502, "bad gateway from upstream")
    expect(err.code).toBe("PROVIDER_UNREACHABLE")
    expect(err.friendlyMessage).toMatch(/safe to try again/)
  })

  it("still reports a genuine 4xx contract break as UNKNOWN", () => {
    expect(mapTotalumError(400, "malformed payload").code).toBe("UNKNOWN")
  })
})

describe("transport failures", () => {
  it("names the clock as the cause of a not-yet-valid certificate", () => {
    const err = new TotalumError("TLS_CLOCK", "certificate is not yet valid")
    expect(err.friendlyMessage).toMatch(/clock/)
    expect(friendlyMessageFor("TLS_CLOCK")).toMatch(/certificate/)
  })

  it("says nothing was sent or charged when the connection died first", () => {
    expect(friendlyMessageFor("PROVIDER_UNREACHABLE")).toMatch(/before your plan was sent/)
  })
})
