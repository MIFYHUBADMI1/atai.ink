import { createHash } from "node:crypto"

import { checkRateLimit } from "@/lib/auth/rate-limit"
import { formatResendDuration } from "@/lib/auth/verification-resend"
import { ensureIndexes, rateLimitsCol } from "@/lib/db/collections"
import { AppError } from "@/lib/errors"
import type { RateLimitDoc } from "@/lib/types/db"

export const EMAIL_CHANGE_LIMIT = 3
export const EMAIL_CHANGE_COOLDOWN_MS = 3 * 60 * 1000
export const EMAIL_CHANGE_WINDOW_MS = 24 * 60 * 60 * 1000

const ACCOUNT_ACTION = "change_email"
const COOLDOWN_ACTION = "change_email_cooldown"
const RECIPIENT_ACTION = "change_email_recipient"
const DEVICE_ACTION = "change_email_device"

type Bucket = { count: number; windowStart: number }

export interface EmailChangeIdentity {
  userId: string
  /** null for the page-level read; the recipient cap is only read with an address. */
  email: string | null
  device: string
}

export interface EmailChangeState {
  canRequest: boolean
  reason: "ready" | "cooldown" | "limit"
  used: number
  allowed: number
  remaining: number
  /** Absolute time the next request is allowed, when known. */
  nextRequestAt: number | null
  retryAfterSeconds: number
  message: string
}

export interface EmailChangeUiState {
  enabled: boolean
  label: string
  detail: string
  tone: "default" | "warning" | "locked"
}

function keyOf(action: string, identifier: string): string {
  return `${action}:${identifier}`
}

function hash(value: string): string {
  return createHash("sha256").update(value).digest("hex")
}

function recipientId(email: string): string {
  return hash(email.trim().toLowerCase())
}

function deviceId(device: string): string {
  return hash(device)
}

function activeBucket(doc: RateLimitDoc | null, now: number): Bucket {
  if (!doc || now - doc.windowStart >= EMAIL_CHANGE_WINDOW_MS) return { count: 0, windowStart: now }
  return { count: doc.count, windowStart: doc.windowStart }
}

function limitMessage(account: Bucket, recipient: Bucket | null, device: Bucket): string {
  if (recipient && recipient.count >= EMAIL_CHANGE_LIMIT) {
    return "This address has received too many confirmation emails. Try again in 24 hours."
  }
  if (device.count >= EMAIL_CHANGE_LIMIT) {
    return "Too many email change requests from this device. Try again in 24 hours."
  }
  if (account.count >= EMAIL_CHANGE_LIMIT) {
    return "You've requested too many email changes today. Try again in 24 hours."
  }
  return "Too many email change requests. Try again in 24 hours."
}

/**
 * Reads the change-email budget. It is deliberately separate from the
 * verification-resend budget: a typo correction must remain possible after
 * resends are exhausted. The recipient and device buckets are still shared
 * across accounts by their hashed key, which is what stops one address or
 * one browser from being used to spray confirmation emails.
 */
export async function getEmailChangeState(
  identity: EmailChangeIdentity,
  now = Date.now(),
): Promise<EmailChangeState> {
  await ensureIndexes()
  const col = await rateLimitsCol()
  const [accountDoc, recipientDoc, deviceDoc, cooldownDoc] = await Promise.all([
    col.findOne({ key: keyOf(ACCOUNT_ACTION, identity.userId) }),
    identity.email ? col.findOne({ key: keyOf(RECIPIENT_ACTION, recipientId(identity.email)) }) : null,
    col.findOne({ key: keyOf(DEVICE_ACTION, deviceId(identity.device)) }),
    col.findOne({ key: keyOf(COOLDOWN_ACTION, identity.userId) }),
  ])

  const account = activeBucket(accountDoc, now)
  const recipient = identity.email ? activeBucket(recipientDoc, now) : null
  const device = activeBucket(deviceDoc, now)
  const used = Math.max(account.count, recipient?.count ?? 0, device.count)
  const remaining = Math.max(
    0,
    Math.min(
      EMAIL_CHANGE_LIMIT - account.count,
      recipient ? EMAIL_CHANGE_LIMIT - recipient.count : EMAIL_CHANGE_LIMIT,
      EMAIL_CHANGE_LIMIT - device.count,
    ),
  )

  // A full bucket is stronger than the short cooldown: after the third send
  // the founder should see the 24-hour lock immediately, not a 3-minute wait.
  if (remaining <= 0) {
    const full = [account, recipient, device].filter(
      (bucket): bucket is Bucket => bucket !== null && bucket.count >= EMAIL_CHANGE_LIMIT,
    )
    const retryAfterSeconds = Math.max(
      1,
      ...full.map((bucket) => Math.ceil((bucket.windowStart + EMAIL_CHANGE_WINDOW_MS - now) / 1000)),
    )
    return {
      canRequest: false,
      reason: "limit",
      used,
      allowed: EMAIL_CHANGE_LIMIT,
      remaining: 0,
      nextRequestAt: now + retryAfterSeconds * 1000,
      retryAfterSeconds,
      message: limitMessage(account, recipient, device),
    }
  }

  const cooldownActive =
    cooldownDoc !== null && now - cooldownDoc.windowStart < EMAIL_CHANGE_COOLDOWN_MS
  if (cooldownActive && cooldownDoc) {
    const nextRequestAt = cooldownDoc.windowStart + EMAIL_CHANGE_COOLDOWN_MS
    return {
      canRequest: false,
      reason: "cooldown",
      used,
      allowed: EMAIL_CHANGE_LIMIT,
      remaining,
      nextRequestAt,
      retryAfterSeconds: Math.max(1, Math.ceil((nextRequestAt - now) / 1000)),
      message: "Please wait a few minutes before requesting another email change.",
    }
  }

  return {
    canRequest: true,
    reason: "ready",
    used,
    allowed: EMAIL_CHANGE_LIMIT,
    remaining,
    nextRequestAt: null,
    retryAfterSeconds: 0,
    message: `You can change your email ${remaining} more ${remaining === 1 ? "time" : "times"} today.`,
  }
}

/**
 * Consumes one change-email attempt. The cooldown is first so two concurrent
 * requests cannot both send a confirmation email; the recipient and device
 * buckets are shared across accounts by their hashed key.
 */
export async function consumeEmailChangeRequest(
  identity: EmailChangeIdentity & { email: string },
  now = Date.now(),
): Promise<{ ok: true; state: EmailChangeState } | { ok: false; state: EmailChangeState }> {
  const before = await getEmailChangeState(identity, now)
  if (!before.canRequest) return { ok: false, state: before }

  try {
    await checkRateLimit({
      action: COOLDOWN_ACTION,
      identifier: identity.userId,
      limit: 1,
      windowMs: EMAIL_CHANGE_COOLDOWN_MS,
      errorCode: "RATE_LIMITED",
      message: "Please wait a few minutes before requesting another email change.",
    })
    await checkRateLimit({
      action: DEVICE_ACTION,
      identifier: deviceId(identity.device),
      limit: EMAIL_CHANGE_LIMIT,
      windowMs: EMAIL_CHANGE_WINDOW_MS,
      errorCode: "RATE_LIMITED",
      message: "Too many email change requests from this device. Try again in 24 hours.",
    })
    await checkRateLimit({
      action: RECIPIENT_ACTION,
      identifier: recipientId(identity.email),
      limit: EMAIL_CHANGE_LIMIT,
      windowMs: EMAIL_CHANGE_WINDOW_MS,
      errorCode: "RATE_LIMITED",
      message: "This address has received too many confirmation emails. Try again in 24 hours.",
    })
    await checkRateLimit({
      action: ACCOUNT_ACTION,
      identifier: identity.userId,
      limit: EMAIL_CHANGE_LIMIT,
      windowMs: EMAIL_CHANGE_WINDOW_MS,
      errorCode: "RATE_LIMITED",
      message: "You've requested too many email changes today. Try again in 24 hours.",
    })
  } catch (error) {
    if (!(error instanceof AppError) || error.code !== "RATE_LIMITED") throw error
    return { ok: false, state: await getEmailChangeState(identity, now) }
  }

  return { ok: true, state: await getEmailChangeState(identity, now) }
}

/** The settings page's button copy. A null state means "not loaded yet" and
 * keeps the button usable; the API enforces the same policy. */
export function emailChangeUiState(
  state: EmailChangeState | null,
  now: number,
): EmailChangeUiState {
  if (!state) {
    return { enabled: true, label: "Change email", detail: "", tone: "default" }
  }

  const waitSeconds =
    state.nextRequestAt !== null
      ? Math.max(0, Math.ceil((state.nextRequestAt - now) / 1000))
      : state.retryAfterSeconds

  if (state.reason === "limit") {
    if (waitSeconds > 0) {
      return {
        enabled: false,
        label: `Email changes locked · ${formatResendDuration(waitSeconds * 1000)}`,
        detail: state.message,
        tone: "locked",
      }
    }
    return {
      enabled: true,
      label: "Change email",
      detail: "You can try again now. The server will confirm the latest limit.",
      tone: "warning",
    }
  }

  if (state.reason === "cooldown" && waitSeconds > 0) {
    return {
      enabled: false,
      label: `Change email in ${formatResendDuration(waitSeconds * 1000)}`,
      detail: state.message,
      tone: "default",
    }
  }

  if (state.canRequest) {
    return {
      enabled: true,
      label: "Change email",
      detail: state.message,
      tone: state.remaining === 1 ? "warning" : "default",
    }
  }

  return {
    enabled: true,
    label: "Change email",
    detail: "You can try again now. The server will confirm the latest limit.",
    tone: "warning",
  }
}
