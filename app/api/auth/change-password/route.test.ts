import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  requireUser: vi.fn(),
  verifyPassword: vi.fn(),
  hashPassword: vi.fn(),
  setPasswordHash: vi.fn(),
  createSession: vi.fn(),
  setSessionCookie: vi.fn(),
  destroyAllSessions: vi.fn(),
  checkRateLimit: vi.fn(),
  ingress: vi.fn(),
  passwordPolicy: vi.fn(),
  startSession: vi.fn(),
  session: {
    withTransaction: vi.fn(),
    endSession: vi.fn(),
  },
}))

vi.mock("@/lib/auth/session", () => ({
  requireUser: mocks.requireUser,
  createSession: mocks.createSession,
  setSessionCookie: mocks.setSessionCookie,
  destroyAllSessionsForUser: mocks.destroyAllSessions,
}))
vi.mock("@/lib/auth/crypto", () => ({
  hashPassword: mocks.hashPassword,
  verifyPassword: mocks.verifyPassword,
}))
vi.mock("@/lib/auth/users", () => ({ setPasswordHash: mocks.setPasswordHash }))
vi.mock("@/lib/auth/password-policy", () => ({ assertPasswordAcceptable: mocks.passwordPolicy }))
vi.mock("@/lib/auth/rate-limit", () => ({ checkRateLimit: mocks.checkRateLimit }))
vi.mock("@/lib/auth/request-limit", () => ({ checkAuthRequest: mocks.ingress }))
vi.mock("@/lib/db/mongodb", () => ({ getMongoClient: async () => ({ startSession: mocks.startSession }) }))

import { POST } from "./route"
import { AppError } from "@/lib/errors"

const user = {
  id: "u1",
  email: "ada@example.com",
  authProvider: "password",
  passwordHash: "old-hash",
  emailVerified: true,
}

const request = (body: unknown) =>
  new Request("http://localhost/api/auth/change-password", {
    method: "POST",
    body: JSON.stringify(body),
  })

const validBody = { currentPassword: "old password", newPassword: "new password 10" }

beforeEach(() => {
  vi.resetAllMocks()
  mocks.requireUser.mockResolvedValue(user)
  mocks.verifyPassword.mockResolvedValue(true)
  mocks.hashPassword.mockResolvedValue("new-hash")
  mocks.setPasswordHash.mockResolvedValue(true)
  mocks.createSession.mockResolvedValue("new-session")
  mocks.checkRateLimit.mockResolvedValue(undefined)
  mocks.ingress.mockResolvedValue(undefined)
  mocks.passwordPolicy.mockResolvedValue(undefined)
  mocks.startSession.mockReturnValue(mocks.session)
  mocks.session.withTransaction.mockImplementation(async (callback: () => Promise<void>) => callback())
  mocks.session.endSession.mockResolvedValue(undefined)
})

describe("POST /api/auth/change-password", () => {
  it("changes the password, revokes other sessions and issues a fresh one", async () => {
    const response = await POST(request(validBody))

    expect(response.status).toBe(200)
    expect(mocks.verifyPassword).toHaveBeenCalledWith("old password", "old-hash")
    expect(mocks.passwordPolicy).toHaveBeenCalledWith("new password 10")
    expect(mocks.setPasswordHash).toHaveBeenCalledWith("u1", "new-hash", mocks.session, "old-hash")
    expect(mocks.destroyAllSessions).toHaveBeenCalledWith("u1", mocks.session)
    expect(mocks.session.withTransaction).toHaveBeenCalledWith(expect.any(Function), {
      readConcern: { level: "snapshot" },
      writeConcern: { w: "majority" },
      maxCommitTimeMS: 10_000,
    })
    expect(mocks.setSessionCookie).toHaveBeenCalledWith("new-session")
  })

  it("applies a 5-per-hour and a 5-per-day cap", async () => {
    await POST(request(validBody))

    expect(mocks.checkRateLimit).toHaveBeenCalledWith(
      expect.objectContaining({ action: "password_change", limit: 5, windowMs: 60 * 60 * 1000 }),
    )
    expect(mocks.checkRateLimit).toHaveBeenCalledWith(
      expect.objectContaining({ action: "password_change_daily", limit: 5, windowMs: 24 * 60 * 60 * 1000 }),
    )
  })

  it("does not issue a session when the password write loses a race", async () => {
    mocks.setPasswordHash.mockResolvedValue(false)

    const response = await POST(request(validBody))

    expect(response.status).toBe(409)
    expect(mocks.destroyAllSessions).not.toHaveBeenCalled()
    expect(mocks.createSession).not.toHaveBeenCalled()
    expect(mocks.setSessionCookie).not.toHaveBeenCalled()
  })

  it("does not issue a session when the transaction fails", async () => {
    mocks.session.withTransaction.mockRejectedValue(new Error("transaction aborted"))

    const response = await POST(request(validBody))

    expect(response.status).toBe(500)
    expect(mocks.createSession).not.toHaveBeenCalled()
    expect(mocks.session.endSession).toHaveBeenCalled()
  })

  it("refuses once the daily cap is reached", async () => {
    mocks.checkRateLimit.mockImplementation(({ action }: { action: string }) => {
      if (action === "password_change_daily") {
        throw new AppError("RATE_LIMITED", "You've changed your password too many times today. Try again in 24 hours.")
      }
    })

    const response = await POST(request(validBody))

    expect(response.status).toBe(429)
    expect(mocks.setPasswordHash).not.toHaveBeenCalled()
    expect(mocks.destroyAllSessions).not.toHaveBeenCalled()
  })
})
