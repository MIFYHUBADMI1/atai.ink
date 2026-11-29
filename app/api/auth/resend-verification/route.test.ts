import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  requireUser: vi.fn(),
  ingress: vi.fn(),
  consume: vi.fn(),
  state: vi.fn(),
  send: vi.fn(),
  device: vi.fn(() => "device-1"),
}))

vi.mock("@/lib/auth/session", () => ({ requireUser: mocks.requireUser }))
vi.mock("@/lib/auth/request-limit", () => ({ checkAuthRequest: mocks.ingress }))
vi.mock("@/lib/auth/verification", () => ({ issueAndSendVerificationEmail: mocks.send }))
vi.mock("@/lib/auth/verification-resend-store", () => ({
  consumeVerificationResend: mocks.consume,
  getVerificationResendState: mocks.state,
  deviceBucketForRequest: mocks.device,
}))
vi.mock("@/lib/logging/logger", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }))

import { GET, POST } from "./route"
import { AppError } from "@/lib/errors"
import type { VerificationResendState } from "@/lib/auth/verification-resend"

const user = {
  id: "u1",
  email: "ada@example.com",
  name: "Ada",
  authProvider: "password",
  emailVerified: false,
}

function state(overrides: Partial<VerificationResendState> = {}): VerificationResendState {
  return {
    canResend: true,
    reason: "ready",
    used: 0,
    allowed: 3,
    remaining: 3,
    lastSentAt: null,
    nextResendAt: null,
    lockedUntil: null,
    retryAfterSeconds: 0,
    message: "You have 3 resends left today.",
    ...overrides,
  }
}

const request = (method = "POST") =>
  new Request("http://localhost/api/auth/resend-verification", { method })

beforeEach(() => {
  vi.resetAllMocks()
  mocks.requireUser.mockResolvedValue(user)
  mocks.ingress.mockResolvedValue(undefined)
  mocks.device.mockReturnValue("device-1")
  mocks.state.mockResolvedValue(state())
  mocks.consume.mockResolvedValue({ ok: true, state: state({ used: 1, remaining: 2 }) })
  mocks.send.mockResolvedValue({ sent: true })
})

describe("GET /api/auth/resend-verification", () => {
  it("returns the read-only state for the gate without consuming an attempt", async () => {
    const response = await GET(request("GET"))

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ ok: true, data: { resend: state() } })
    expect(mocks.consume).not.toHaveBeenCalled()
    expect(mocks.send).not.toHaveBeenCalled()
    expect(mocks.state).toHaveBeenCalledWith({
      userId: "u1",
      email: "ada@example.com",
      device: "device-1",
    })
  })
})

describe("POST /api/auth/resend-verification", () => {
  it("does nothing for an account that is already verified", async () => {
    mocks.requireUser.mockResolvedValue({ ...user, emailVerified: true })

    const response = await POST(request())

    expect(await response.json()).toEqual({ ok: true, data: { alreadyVerified: true } })
    expect(mocks.consume).not.toHaveBeenCalled()
    expect(mocks.send).not.toHaveBeenCalled()
  })

  it("returns a 429 with the remaining count and lockout metadata", async () => {
    const locked = state({
      canResend: false,
      reason: "locked",
      used: 3,
      remaining: 0,
      lockedUntil: Date.now() + 60_000,
      retryAfterSeconds: 60,
      message: "Verification resends are locked for 24 hours.",
    })
    mocks.consume.mockResolvedValue({ ok: false, state: locked })

    const response = await POST(request())

    expect(response.status).toBe(429)
    expect(response.headers.get("Retry-After")).toBe("60")
    const body = await response.json()
    expect(body.error).toMatchObject({
      code: "VERIFICATION_RATE_LIMITED",
      message: "Verification resends are locked for 24 hours.",
      meta: { reason: "locked", remaining: 0, allowed: 3, retryAfterSeconds: 60 },
    })
    expect(mocks.send).not.toHaveBeenCalled()
  })

  it("consumes the attempt before sending and returns what is left", async () => {
    const after = state({ used: 1, remaining: 2 })
    mocks.consume.mockResolvedValue({ ok: true, state: after })

    const response = await POST(request())

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ ok: true, data: { sent: true, resend: after } })
    expect(mocks.consume).toHaveBeenCalledWith({
      userId: "u1",
      email: "ada@example.com",
      device: "device-1",
    })
    expect(mocks.send).toHaveBeenCalledWith("u1", "ada@example.com", "Ada")
    expect(mocks.consume.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.send.mock.invocationCallOrder[0],
    )
  })

  it("still reports the remaining count when delivery is unconfigured", async () => {
    mocks.send.mockResolvedValue({ sent: false, reason: "unconfigured" })

    const response = await POST(request())

    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({
      ok: true,
      data: { sent: false, reason: "unconfigured", resend: { remaining: 2 } },
    })
  })

  it("stops at ingress throttling before reading the budget", async () => {
    mocks.ingress.mockRejectedValueOnce(new AppError("RATE_LIMITED"))

    const response = await POST(request())

    expect(response.status).toBe(429)
    expect(mocks.requireUser).not.toHaveBeenCalled()
    expect(mocks.consume).not.toHaveBeenCalled()
  })
})
