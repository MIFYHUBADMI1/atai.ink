import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  requireUser: vi.fn(),
  verifyPassword: vi.fn(),
  ingress: vi.fn(),
  sendMail: vi.fn(),
  insertToken: vi.fn(),
  deleteTokens: vi.fn(),
  findUser: vi.fn(),
  grantBudget: vi.fn(),
  device: vi.fn(() => "device-1"),
  consume: vi.fn(),
  state: vi.fn(),
  smtp: vi.fn(() => true),
}))

vi.mock("@/lib/auth/session", () => ({ requireUser: mocks.requireUser }))
vi.mock("@/lib/auth/crypto", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/auth/crypto")>()
  return { ...actual, verifyPassword: mocks.verifyPassword }
})
vi.mock("@/lib/auth/users", () => ({ normalizeEmail: (value: string) => value.trim().toLowerCase() }))
vi.mock("@/lib/auth/verification-resend-store", () => ({
  deviceBucketForRequest: mocks.device,
  grantEmailChangeResendBudget: mocks.grantBudget,
}))
vi.mock("@/lib/auth/email-change-limit", () => ({
  consumeEmailChangeRequest: mocks.consume,
  getEmailChangeState: mocks.state,
}))
vi.mock("@/lib/auth/request-limit", () => ({ checkAuthRequest: mocks.ingress }))
vi.mock("@/lib/email/mailer", () => ({ sendMail: mocks.sendMail }))
vi.mock("@/lib/db/collections", () => ({
  ensureIndexes: vi.fn(async () => {}),
  usersCol: async () => ({ findOne: mocks.findUser }),
  verificationTokensCol: async () => ({ deleteMany: mocks.deleteTokens, insertOne: mocks.insertToken }),
}))
vi.mock("@/lib/env", () => ({
  getPublicBaseUrl: () => "http://localhost",
  isSmtpConfigured: mocks.smtp,
}))

import { GET, POST } from "./route"
import type { EmailChangeState } from "@/lib/settings/email-change-ui"

const user = {
  id: "u1",
  email: "ada@example.com",
  name: "Ada",
  authProvider: "password",
  passwordHash: "hash",
  emailVerified: false,
}

const request = (body: unknown) =>
  new Request("http://localhost/api/auth/change-email", { method: "POST", body: JSON.stringify(body) })

function state(overrides: Partial<EmailChangeState> = {}): EmailChangeState {
  return {
    canRequest: true,
    reason: "ready",
    used: 0,
    allowed: 3,
    remaining: 3,
    nextRequestAt: null,
    retryAfterSeconds: 0,
    message: "You can change your email 3 more times today.",
    ...overrides,
  }
}

beforeEach(() => {
  vi.resetAllMocks()
  mocks.requireUser.mockResolvedValue(user)
  mocks.verifyPassword.mockResolvedValue(true)
  mocks.ingress.mockResolvedValue(undefined)
  mocks.sendMail.mockResolvedValue(undefined)
  mocks.findUser.mockResolvedValue(null)
  mocks.deleteTokens.mockResolvedValue({ deletedCount: 0 })
  mocks.insertToken.mockResolvedValue({ insertedId: "t1" })
  mocks.grantBudget.mockResolvedValue(undefined)
  mocks.device.mockReturnValue("device-1")
  mocks.consume.mockResolvedValue({ ok: true, state: state({ used: 1, remaining: 2 }) })
  mocks.state.mockResolvedValue(state())
  mocks.smtp.mockReturnValue(true)
})

describe("GET /api/auth/change-email", () => {
  it("returns the read-only budget without consuming an attempt", async () => {
    const response = await GET(new Request("http://localhost/api/auth/change-email", { method: "GET" }))

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ ok: true, data: { change: state() } })
    expect(mocks.consume).not.toHaveBeenCalled()
    expect(mocks.state).toHaveBeenCalledWith({ userId: "u1", email: null, device: "device-1" })
  })

  it("includes the recipient bucket when the dialog passes an address", async () => {
    const response = await GET(
      new Request("http://localhost/api/auth/change-email?email=New%40Example.com", { method: "GET" }),
    )

    expect(response.status).toBe(200)
    expect(mocks.state).toHaveBeenCalledWith({
      userId: "u1",
      email: "new@example.com",
      device: "device-1",
    })
  })
})

describe("POST /api/auth/change-email", () => {
  it("requires the current password for a password account", async () => {
    const response = await POST(request({ newEmail: "new@example.com" }))

    expect(response.status).toBe(422)
    expect(mocks.consume).not.toHaveBeenCalled()
    expect(mocks.insertToken).not.toHaveBeenCalled()
    expect(mocks.verifyPassword).not.toHaveBeenCalled()
  })

  it("refuses a wrong current password", async () => {
    mocks.verifyPassword.mockResolvedValue(false)

    const response = await POST(request({ newEmail: "new@example.com", currentPassword: "wrong" }))

    expect(response.status).toBe(422)
    expect(mocks.consume).not.toHaveBeenCalled()
    expect(mocks.insertToken).not.toHaveBeenCalled()
  })

  it("consumes the send budget before issuing a token", async () => {
    const response = await POST(
      request({ newEmail: "New@Example.com", currentPassword: "correct horse battery staple" }),
    )

    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({
      ok: true,
      data: { sent: true, change: { remaining: 2 } },
    })
    expect(mocks.verifyPassword).toHaveBeenCalledWith("correct horse battery staple", "hash")
    expect(mocks.consume).toHaveBeenCalledWith({
      userId: "u1",
      email: "new@example.com",
      device: "device-1",
    })
    expect(mocks.consume.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.insertToken.mock.invocationCallOrder[0],
    )

    const token = mocks.insertToken.mock.calls[0][0]
    expect(token.purpose).toBe("email_change")
    expect(token.metadata).toEqual({ newEmail: "new@example.com", oldEmail: "ada@example.com" })
    expect(mocks.grantBudget).toHaveBeenCalledWith({
      userId: "u1",
      email: "new@example.com",
      device: "device-1",
    })
    expect(mocks.sendMail).toHaveBeenCalledWith(
      expect.objectContaining({ to: "new@example.com" }),
    )
  })

  it("works before the account is verified, so a typo can be corrected", async () => {
    expect(user.emailVerified).toBe(false)

    const response = await POST(request({ newEmail: "new@example.com", currentPassword: "right" }))

    expect(response.status).toBe(200)
    expect(mocks.insertToken).toHaveBeenCalledOnce()
  })

  it("does not ask a social account for a password it never had", async () => {
    mocks.requireUser.mockResolvedValue({ ...user, authProvider: "google", passwordHash: undefined })

    const response = await POST(request({ newEmail: "new@example.com" }))

    expect(response.status).toBe(200)
    expect(mocks.verifyPassword).not.toHaveBeenCalled()
    expect(mocks.insertToken).toHaveBeenCalledOnce()
  })

  it("refuses the address already on the account", async () => {
    const response = await POST(request({ newEmail: "ada@example.com", currentPassword: "right" }))

    expect(response.status).toBe(422)
    expect(mocks.consume).not.toHaveBeenCalled()
    expect(mocks.insertToken).not.toHaveBeenCalled()
  })

  it("does not carry a resend budget for an already verified account", async () => {
    mocks.requireUser.mockResolvedValue({ ...user, emailVerified: true })

    const response = await POST(request({ newEmail: "new@example.com", currentPassword: "right" }))

    expect(response.status).toBe(200)
    expect(mocks.grantBudget).not.toHaveBeenCalled()
  })

  it("returns a 429 with Retry-After and the cooldown state", async () => {
    const cooldown = state({
      canRequest: false,
      reason: "cooldown",
      nextRequestAt: Date.now() + 120_000,
      retryAfterSeconds: 120,
      message: "Please wait a few minutes before requesting another email change.",
    })
    mocks.consume.mockResolvedValue({ ok: false, state: cooldown })

    const response = await POST(request({ newEmail: "new@example.com", currentPassword: "right" }))

    expect(response.status).toBe(429)
    expect(response.headers.get("Retry-After")).toBe("120")
    expect(await response.json()).toMatchObject({
      ok: false,
      error: {
        code: "RATE_LIMITED",
        message: "Please wait a few minutes before requesting another email change.",
        meta: { reason: "cooldown", remaining: 3, allowed: 3, retryAfterSeconds: 120 },
      },
    })
    expect(mocks.insertToken).not.toHaveBeenCalled()
    expect(mocks.sendMail).not.toHaveBeenCalled()
  })

  it("returns a 429 when the account, recipient or device cap is reached", async () => {
    const limit = state({
      canRequest: false,
      reason: "limit",
      used: 3,
      remaining: 0,
      nextRequestAt: Date.now() + 86_400_000,
      retryAfterSeconds: 86_400,
      message: "This address has received too many confirmation emails. Try again in 24 hours.",
    })
    mocks.consume.mockResolvedValue({ ok: false, state: limit })

    const response = await POST(request({ newEmail: "new@example.com", currentPassword: "right" }))

    expect(response.status).toBe(429)
    expect(response.headers.get("Retry-After")).toBe("86400")
    expect((await response.json()).error.meta).toMatchObject({ reason: "limit", remaining: 0 })
    expect(mocks.insertToken).not.toHaveBeenCalled()
  })

  it("does not consume a budget when SMTP is not configured", async () => {
    mocks.smtp.mockReturnValue(false)

    const response = await POST(
      request({ newEmail: "new@example.com", currentPassword: "right" }),
    )

    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({
      ok: true,
      data: { sent: false, reason: "unconfigured" },
    })
    expect(mocks.consume).not.toHaveBeenCalled()
    expect(mocks.insertToken).not.toHaveBeenCalled()
  })
})
