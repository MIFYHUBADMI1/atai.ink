import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  isSmtpConfigured: vi.fn(),
  isResendConfigured: vi.fn(),
  sendResendEmail: vi.fn(),
  loggerError: vi.fn(),
}))

vi.mock("@/lib/env", () => ({
  isSmtpConfigured: mocks.isSmtpConfigured,
  getSmtpConfig: () => ({ host: "smtp.test", port: 587, user: "u", password: "p", from: "hi@atai.ink" }),
}))

vi.mock("@/lib/email/resend", () => ({
  isResendConfigured: mocks.isResendConfigured,
  sendResendEmail: mocks.sendResendEmail,
}))

vi.mock("@/lib/logging/logger", () => ({
  logger: { error: mocks.loggerError, warn: vi.fn(), info: vi.fn() },
}))

const { sendMail } = await import("./mailer")

const message = {
  to: "ada@example.com",
  subject: "Report",
  html: "<p>Report</p>",
  text: "Report",
}

describe("sendMail", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("uses Resend when SMTP is not configured", async () => {
    mocks.isSmtpConfigured.mockReturnValue(false)
    mocks.isResendConfigured.mockReturnValue(true)
    mocks.sendResendEmail.mockResolvedValue({ id: "email_1" })

    await sendMail({ ...message, idempotencyKey: "agent-report-run_1" })

    expect(mocks.sendResendEmail).toHaveBeenCalledWith({
      ...message,
      idempotencyKey: "agent-report-run_1",
    })
  })

  it("fails honestly when neither provider is configured", async () => {
    mocks.isSmtpConfigured.mockReturnValue(false)
    mocks.isResendConfigured.mockReturnValue(false)

    await expect(sendMail(message)).rejects.toMatchObject({ code: "EMAIL_UNAVAILABLE" })
    expect(mocks.sendResendEmail).not.toHaveBeenCalled()
  })
})
