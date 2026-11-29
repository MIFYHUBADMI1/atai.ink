import { createHash } from "node:crypto"

import { clientIpBucket } from "@/lib/api/client-ip"
import { checkRateLimit } from "@/lib/auth/rate-limit"
import {
  allowedFor,
  computeVerificationResendState,
  VERIFICATION_RESEND_COOLDOWN_MS,
  VERIFICATION_RESEND_LOCK_MS,
  VERIFICATION_RESEND_WINDOW_MS,
  type VerificationResendBucket,
  type VerificationResendState,
} from "@/lib/auth/verification-resend"
import { rateLimitsCol, ensureIndexes } from "@/lib/db/collections"
import { AppError } from "@/lib/errors"
import type { RateLimitDoc } from "@/lib/types/db"

const ACCOUNT_ACTION = "verification_resend_account"
const EMAIL_ACTION = "verification_resend_email"
const DEVICE_ACTION = "verification_resend_device"
const COOLDOWN_ACTION = "verification_resend_cooldown"
const LOCK_ACTION = "verification_resend_lock"

type BucketDoc = Pick<RateLimitDoc, "count" | "windowStart" | "extraGranted">

function keyOf(action: string, identifier: string): string {
  return `${action}:${identifier}`
}

function hash(value: string): string {
  return createHash("sha256").update(value).digest("hex")
}

function accountIdentifier(userId: string): string {
  return userId
}

function emailIdentifier(email: string): string {
  return hash(email.trim().toLowerCase())
}

function deviceIdentifier(device: string): string {
  return hash(device)
}

function lockIdentifier(scope: "account" | "email" | "device", identifier: string): string {
  return `${scope}:${identifier}`
}

/**
 * A device fingerprint is the verified client IP plus the user agent. The raw
 * values never reach the rate-limit store; only a SHA-256 hash does.
 */
export function deviceBucketForRequest(req: Request): string {
  return `${clientIpBucket(req)}|${req.headers.get("user-agent") ?? "unknown"}`
}

async function readDoc(action: string, identifier: string): Promise<BucketDoc | null> {
  const col = await rateLimitsCol()
  return col.findOne({ key: keyOf(action, identifier) })
}

function activeBucket(doc: BucketDoc | null, now: number): VerificationResendBucket {
  if (!doc || now - doc.windowStart >= VERIFICATION_RESEND_WINDOW_MS) {
    return { count: 0, windowStart: now, extraGranted: 0 }
  }
  return { count: doc.count, windowStart: doc.windowStart, extraGranted: doc.extraGranted ?? 0 }
}

async function readLock(
  scope: "account" | "email" | "device",
  identifier: string,
  now: number,
): Promise<number | null> {
  const col = await rateLimitsCol()
  const doc = await col.findOne({ key: keyOf(LOCK_ACTION, lockIdentifier(scope, identifier)) })
  if (!doc) return null
  const until = doc.windowStart + VERIFICATION_RESEND_LOCK_MS
  return until > now ? until : null
}

export interface VerificationResendIdentity {
  userId: string
  email: string
  device: string
}

/** The current answer for the gate and the API. Pure reads; a GET never
 * consumes an attempt or writes a lock. */
export async function getVerificationResendState(
  identity: VerificationResendIdentity,
  now = Date.now(),
): Promise<VerificationResendState> {
  await ensureIndexes()
  const emailId = emailIdentifier(identity.email)
  const deviceId = deviceIdentifier(identity.device)
  const [account, email, device, cooldown, accountLock, emailLock, deviceLock] = await Promise.all([
    readDoc(ACCOUNT_ACTION, accountIdentifier(identity.userId)),
    readDoc(EMAIL_ACTION, emailId),
    readDoc(DEVICE_ACTION, deviceId),
    readDoc(COOLDOWN_ACTION, identity.userId),
    readLock("account", accountIdentifier(identity.userId), now),
    readLock("email", emailId, now),
    readLock("device", deviceId, now),
  ])

  const cooldownActive = cooldown !== null && now - cooldown.windowStart < VERIFICATION_RESEND_COOLDOWN_MS
  const locks = [accountLock, emailLock, deviceLock].filter((value): value is number => value !== null)

  return computeVerificationResendState(
    {
      account: activeBucket(account, now),
      email: activeBucket(email, now),
      device: activeBucket(device, now),
      lastSentAt: cooldownActive && cooldown ? cooldown.windowStart : null,
      lockedUntil: locks.length > 0 ? Math.max(...locks) : null,
    },
    now,
  )
}

async function lockVerificationResends(identity: VerificationResendIdentity, now: number): Promise<void> {
  const col = await rateLimitsCol()
  const entries = [
    ["account", accountIdentifier(identity.userId)],
    ["email", emailIdentifier(identity.email)],
    ["device", deviceIdentifier(identity.device)],
  ] as const
  await Promise.all(
    entries.map(([scope, identifier]) => {
      const key = keyOf(LOCK_ACTION, lockIdentifier(scope, identifier))
      return col.updateOne(
        { key },
        { $set: { key, count: 1, windowStart: now, expiresAt: new Date(now + VERIFICATION_RESEND_LOCK_MS) } },
        { upsert: true },
      )
    }),
  )
}

/**
 * Consumes one resend attempt. Returns `ok: false` rather than throwing so the
 * route can send the remaining count and lockout metadata with its 429.
 */
export async function consumeVerificationResend(
  identity: VerificationResendIdentity,
  now = Date.now(),
): Promise<{ ok: true; state: VerificationResendState } | { ok: false; state: VerificationResendState }> {
  const before = await getVerificationResendState(identity, now)
  if (!before.canResend) {
    if (before.reason === "limit") await lockVerificationResends(identity, now)
    return { ok: false, state: before }
  }

  const accountId = accountIdentifier(identity.userId)
  const emailId = emailIdentifier(identity.email)
  const deviceId = deviceIdentifier(identity.device)
  const [account, email] = await Promise.all([
    readDoc(ACCOUNT_ACTION, accountId),
    readDoc(EMAIL_ACTION, emailId),
  ])
  const accountAllowed = allowedFor(activeBucket(account, now))
  const emailAllowed = allowedFor(activeBucket(email, now))

  try {
    await checkRateLimit({
      action: COOLDOWN_ACTION,
      identifier: identity.userId,
      limit: 1,
      windowMs: VERIFICATION_RESEND_COOLDOWN_MS,
      errorCode: "VERIFICATION_RATE_LIMITED",
    })
    await checkRateLimit({
      action: DEVICE_ACTION,
      identifier: deviceId,
      limit: 3,
      windowMs: VERIFICATION_RESEND_WINDOW_MS,
      errorCode: "VERIFICATION_RATE_LIMITED",
    })
    await checkRateLimit({
      action: EMAIL_ACTION,
      identifier: emailId,
      limit: emailAllowed,
      windowMs: VERIFICATION_RESEND_WINDOW_MS,
      errorCode: "VERIFICATION_RATE_LIMITED",
    })
    await checkRateLimit({
      action: ACCOUNT_ACTION,
      identifier: accountId,
      limit: accountAllowed,
      windowMs: VERIFICATION_RESEND_WINDOW_MS,
      errorCode: "VERIFICATION_RATE_LIMITED",
    })
  } catch (error) {
    if (!(error instanceof AppError) || error.code !== "VERIFICATION_RATE_LIMITED") throw error
    const after = await getVerificationResendState(identity, now)
    if (after.reason === "limit" || after.remaining <= 0) {
      await lockVerificationResends(identity, now)
    }
    return { ok: false, state: await getVerificationResendState(identity, now) }
  }

  const [accountAfter, emailAfter, deviceAfter] = await Promise.all([
    readDoc(ACCOUNT_ACTION, accountId),
    readDoc(EMAIL_ACTION, emailId),
    readDoc(DEVICE_ACTION, deviceId),
  ])
  const reached =
    activeBucket(accountAfter, now).count >= accountAllowed ||
    activeBucket(emailAfter, now).count >= emailAllowed ||
    activeBucket(deviceAfter, now).count >= 3
  if (reached) await lockVerificationResends(identity, now)

  return { ok: true, state: await getVerificationResendState(identity, now) }
}

/**
 * The first verification email is not a resend, but it starts the 3-minute
 * cooldown — otherwise "resend" is immediately available right after sign-up.
 */
export async function recordInitialVerificationSend(
  userId: string,
  now = Date.now(),
): Promise<void> {
  await ensureIndexes()
  const col = await rateLimitsCol()
  const key = keyOf(COOLDOWN_ACTION, userId)
  await col.updateOne(
    { key },
    {
      $set: {
        key,
        count: 1,
        windowStart: now,
        expiresAt: new Date(now + VERIFICATION_RESEND_COOLDOWN_MS),
      },
    },
    { upsert: true },
  )
}

/**
 * Correcting an unverified address must not reset the counter. The account
 * keeps its usage and earns at most two extra attempts; the new email bucket
 * is seeded from the account's usage so a fresh address is not a fresh 3.
 */
export async function grantEmailChangeResendBudget(
  identity: VerificationResendIdentity,
  now = Date.now(),
): Promise<void> {
  await ensureIndexes()
  const col = await rateLimitsCol()
  const accountId = accountIdentifier(identity.userId)
  const account = await readDoc(ACCOUNT_ACTION, accountId)
  const accountActive = account !== null && now - account.windowStart < VERIFICATION_RESEND_WINDOW_MS
  const windowStart = accountActive && account ? account.windowStart : now
  const accountCount = accountActive && account ? account.count : 0

  if (accountActive) {
    await col.updateOne(
      { key: keyOf(ACCOUNT_ACTION, accountId) },
      { $set: { extraGranted: 2, expiresAt: new Date(windowStart + VERIFICATION_RESEND_WINDOW_MS) } },
    )
  } else {
    const key = keyOf(ACCOUNT_ACTION, accountId)
    await col.updateOne(
      { key },
      {
        $set: {
          key,
          count: 0,
          windowStart,
          extraGranted: 2,
          expiresAt: new Date(windowStart + VERIFICATION_RESEND_WINDOW_MS),
        },
      },
      { upsert: true },
    )
  }

  const emailId = emailIdentifier(identity.email)
  const email = await readDoc(EMAIL_ACTION, emailId)
  const emailActive = email !== null && now - email.windowStart < VERIFICATION_RESEND_WINDOW_MS
  const emailWindowStart = emailActive && email ? email.windowStart : windowStart
  const emailCount = Math.max(emailActive && email ? email.count : 0, accountCount)

  if (emailActive) {
    await col.updateOne(
      { key: keyOf(EMAIL_ACTION, emailId) },
      {
        $max: { count: emailCount },
        $set: { extraGranted: 2, expiresAt: new Date(emailWindowStart + VERIFICATION_RESEND_WINDOW_MS) },
      },
    )
  } else {
    const key = keyOf(EMAIL_ACTION, emailId)
    await col.updateOne(
      { key },
      {
        $set: {
          key,
          count: emailCount,
          windowStart: emailWindowStart,
          extraGranted: 2,
          expiresAt: new Date(emailWindowStart + VERIFICATION_RESEND_WINDOW_MS),
        },
      },
      { upsert: true },
    )
  }
}
