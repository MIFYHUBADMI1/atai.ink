import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  requireUser: vi.fn(),
  verifyPassword: vi.fn(),
  rateLimit: vi.fn(),
  ingress: vi.fn(),
  sendMail: vi.fn(),
  insertToken: vi.fn(),
  deleteTokens: vi.fn(),
  findUser: vi.fn(),
  grantBudget: vi.fn(),
  device: vi.fn(() => "device-1"),
}))

vi.mock("@/lib/auth/session", () => ({ requireUser: mocks.requireUser }))
vi.mock("@/lib/auth/crypto", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/auth/crypto")>()
  return { ...actual, verifyPassword: mocks.verifyPassword }
})
vi.mock("@/lib/auth/users", () => ({ normalizeEmail: (value: string) => value.trim().toLowerCase() }))
vi.mock("@/lib/auth/rate-limit", () => ({ checkRateLimit: mocks.rateLimit }))
vi.mock("@/lib/auth/verification-resend-store", () => ({
  deviceBucketForRequest: mocks.device,
  grantEmailChangeResendBudget: mocks.grantBudget,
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
  isSmtpConfigured: () => true,
}))

import { POST } from "./route"
import { AppError } from "@/lib/errors"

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

beforeEach(() => {
  vi.resetAllMocks()
  mocks.requireUser.mockResolvedValue(user)
  mocks.verifyPassword.mockResolvedValue(true)
  mocks.rateLimit.mockResolvedValue(undefined)
  mocks.ingress.mockResolvedValue(undefined)
  mocks.sendMail.mockResolvedValue(undefined)
  mocks.findUser.mockResolvedValue(null)
  mocks.deleteTokens.mockResolvedValue({ deletedCount: 0 })
  mocks.insertToken.mockResolvedValue({ insertedId: "t1" })
  mocks.grantBudget.mockResolvedValue(undefined)
})

describe("POST /api/auth/change-email", () => {
  it("requires the current password for a password account", async () => {
    const response = await POST(request({ newEmail: "new@example.com" }))

    expect(response.status).toBe(422)
    expect(mocks.insertToken).not.toHaveBeenCalled()
    expect(mocks.verifyPassword).not.toHaveBeenCalled()
  })

  it("refuses a wrong current password", async () => {
    mocks.verifyPassword.mockResolvedValue(false)

    const response = await POST(request({ newEmail: "new@example.com", currentPassword: "wrong" }))

    expect(response.status).toBe(422)
    expect(mocks.insertToken).not.toHaveBeenCalled()
  })

  it("issues a token bound to the old address once re-authenticated", async () => {
    const response = await POST(
      request({ newEmail: "New@Example.com", currentPassword: "correct horse battery staple" }),
    )

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ ok: true, data: { sent: true } })
    expect(mocks.verifyPassword).toHaveBeenCalledWith("correct horse battery staple", "hash")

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
    expect(mocks.insertToken).not.toHaveBeenCalled()
  })

  it("does not carry a resend budget for an already verified account", async () => {
    mocks.requireUser.mockResolvedValue({ ...user, emailVerified: true })

    const response = await POST(request({ newEmail: "new@example.com", currentPassword: "right" }))

    expect(response.status).toBe(200)
    expect(mocks.grantBudget).not.toHaveBeenCalled()
  })

  it("refuses during the 3-minute cooldown", async () => {
    mocks.rateLimit.mockImplementation(({ action }: { action: string }) => {
      if (action === "change_email_cooldown") {
        throw new AppError("RATE_LIMITED", "Please wait a few minutes before requesting another email change.")
      }
    })

    const response = await POST(request({ newEmail: "new@example.com", currentPassword: "right" }))

    expect(response.status).toBe(429)
    expect(mocks.insertToken).not.toHaveBeenCalled()
    expect(mocks.sendMail).not.toHaveBeenCalled()
  })

  it("refuses beyond three email changes in 24 hours", async () => {
    mocks.rateLimit.mockImplementation(({ action }: { action: string }) => {
      if (action === "change_email") {
        throw new AppError("RATE_LIMITED", "You've requested too many email changes today. Try again in 24 hours.")
      }
    })

    const response = await POST(request({ newEmail: "new@example.com", currentPassword: "right" }))

    expect(response.status).toBe(429)
    expect(mocks.insertToken).not.toHaveBeenCalled()
  })
})
