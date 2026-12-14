import nodemailer from "nodemailer"
import { getSmtpConfig, isSmtpConfigured } from "@/lib/env"
import { AppError } from "@/lib/errors"
import { isResendConfigured, sendResendEmail } from "@/lib/email/resend"
import { logger } from "@/lib/logging/logger"

let cachedTransporter: ReturnType<typeof nodemailer.createTransport> | null = null

function getTransporter() {
  if (cachedTransporter) return cachedTransporter
  const config = getSmtpConfig()
  cachedTransporter = nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.port === 465,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
    auth: { user: config.user, pass: config.password },
  })
  return cachedTransporter
}

export async function sendMail(params: {
  to: string
  subject: string
  html: string
  text: string
  /** Stable key for a retryable message when the provider supports it. */
  idempotencyKey?: string
}): Promise<void> {
  try {
    // SMTP stays the default when it is configured. Resend is the fallback for
    // deployments that configured the platform mail provider but not SMTP.
    if (isSmtpConfigured()) {
      const config = getSmtpConfig()
      await getTransporter().sendMail({
        from: `Atai <${config.from}>`,
        to: params.to,
        subject: params.subject,
        html: params.html,
        text: params.text,
      })
      return
    }
    if (isResendConfigured()) {
      await sendResendEmail({
        to: params.to,
        subject: params.subject,
        html: params.html,
        text: params.text,
        idempotencyKey: params.idempotencyKey,
      })
      return
    }
    throw new AppError("EMAIL_UNAVAILABLE", "Email sending is not configured yet.", 503)
  } catch (error) {
    logger.error("email.send_failed", "Email delivery failed", {
      provider: isSmtpConfigured() ? "smtp" : isResendConfigured() ? "resend" : "none",
      message: error instanceof Error ? error.message : String(error),
    })
    throw new AppError("EMAIL_UNAVAILABLE")
  }
}
