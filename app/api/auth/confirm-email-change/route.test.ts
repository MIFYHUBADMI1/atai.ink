import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  claim: vi.fn(),
  updateMany: vi.fn(),
  findUser: vi.fn(),
  updateUser: vi.fn(),
  markVerified: vi.fn(),
  revoke: vi.fn(),
  sendMail: vi.fn(),
  ingress: vi.fn(),
}))

vi.mock("@/lib/db/collections", () => ({
  verificationTokensCol: async () => ({ findOneAndUpdate: mocks.claim, updateMany: mocks.updateMany }),
  usersCol: async () => ({ findOne: mocks.findUser, updateOne: mocks.updateUser }),
}))
vi.mock("@/lib/auth/users", () => ({
  markEmailVerified: mocks.markVerified,
  normalizeEmail: (value: string) => value.trim().toLowerCase(),
}))
vi.mock("@/lib/auth/session", () => ({
  destroyAllSessionsForUser: mocks.revoke,
  clearSessionCookie: async () => ["Atai_session=; Path=/; Max-Age=0"],
}))
vi.mock("@/lib/email/mailer", () => ({ sendMail: mocks.sendMail }))
vi.mock("@/lib/auth/request-limit", () => ({ checkAuthRequest: mocks.ingress }))
vi.mock("@/lib/logging/logger", () => ({ logger: { info: vi.fn(), error: vi.fn(), warn: vi.fn() } }))

import { POST } from "./route"

const token = "a".repeat(43)
const request = (body: unknown) =>
  new Request("http://localhost/api/auth/confirm-email-change", { method: "POST", body: JSON.stringify(body) })

function happyRecord(overrides: Record<string, unknown> = {}) {
  return {
    userId: "u1",
    metadata: { newEmail: "new@example.com", oldEmail: "old@example.com" },
    ...overrides,
  }
}

beforeEach(() => {
  vi.resetAllMocks()
  mocks.ingress.mockResolvedValue(undefined)
  mocks.claim.mockResolvedValue(happyRecord())
  mocks.findUser.mockResolvedValueOnce({ id: "u1", name: "Ada", email: "old@example.com" }).mockResolvedValueOnce(null)
  mocks.updateUser.mockResolvedValue({ modifiedCount: 1 })
  mocks.updateMany.mockResolvedValue({ modifiedCount: 1 })
  mocks.markVerified.mockResolvedValue(undefined)
  mocks.revoke.mockResolvedValue(undefined)
  mocks.sendMail.mockResolvedValue(undefined)
})

describe("POST /api/auth/confirm-email-change", () => {
  it("changes the address, verifies it, and signs every session out", async () => {
    const response = await POST(request({ token }))

    expect(response.status).toBe(200)
    const body = await response.json()
    expect(body.data.signedOut).toBe(true)

    expect(mocks.updateUser).toHaveBeenCalledWith(
      { id: "u1" },
      { $set: { email: "new@example.com", updatedAt: expect.any(Number) } },
    )
    expect(mocks.markVerified).toHaveBeenCalledWith("u1")
    expect(mocks.revoke).toHaveBeenCalledWith("u1")
    expect(mocks.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ userId: "u1", purpose: "email_change" }),
      expect.objectContaining({ $set: expect.objectContaining({ usedAt: expect.any(Number) }) }),
    )
  })

  it("warns the old address, because that is the party who may not know", async () => {
    await POST(request({ token }))

    expect(mocks.sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: "old@example.com",
        subject: expect.stringContaining("email address was changed"),
      }),
    )
  })

  it("does not undo a completed change when the notice cannot be delivered", async () => {
    mocks.sendMail.mockRejectedValue(new Error("smtp down"))

    const response = await POST(request({ token }))

    expect(response.status).toBe(200)
    expect(mocks.updateUser).toHaveBeenCalledOnce()
  })

  it("changes nothing when the new address was taken in the meantime", async () => {
    mocks.findUser
      .mockReset()
      .mockResolvedValueOnce({ id: "u1", name: "Ada", email: "old@example.com" })
      .mockResolvedValueOnce({ id: "u2", email: "new@example.com" })

    const response = await POST(request({ token }))

    expect(response.status).toBe(422)
    expect(mocks.updateUser).not.toHaveBeenCalled()
    expect(mocks.revoke).not.toHaveBeenCalled()
    expect(mocks.sendMail).not.toHaveBeenCalled()
  })

  it("rejects a token that carries no new address", async () => {
    mocks.claim.mockResolvedValue(happyRecord({ metadata: { oldEmail: "old@example.com" } }))

    const response = await POST(request({ token }))

    expect(response.status).toBe(400)
    expect(mocks.updateUser).not.toHaveBeenCalled()
  })

  it("rejects a token that was already consumed", async () => {
    mocks.claim.mockResolvedValue(null)

    const response = await POST(request({ token }))

    expect(response.status).toBe(400)
    expect(mocks.updateUser).not.toHaveBeenCalled()
  })
})
