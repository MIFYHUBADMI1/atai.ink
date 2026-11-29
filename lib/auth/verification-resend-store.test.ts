import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const database = vi.hoisted(() => {
  type Row = {
    key: string
    count: number
    windowStart: number
    expiresAt: Date
    extraGranted?: number
  }
  const rows = new Map<string, Row>()

  function applySet(key: string, update: Record<string, unknown>) {
    const existing = rows.get(key)
    const next: Record<string, unknown> = { ...(existing ?? { key }), ...(update.$set as object) }
    const max = update.$max as Record<string, number> | undefined
    if (max) for (const [field, value] of Object.entries(max)) next[field] = Math.max(Number(next[field] ?? 0), value)
    const onInsert = update.$setOnInsert as object | undefined
    if (onInsert && !existing) Object.assign(next, onInsert)
    for (const field of Object.keys((update.$unset as object | undefined) ?? {})) delete next[field]
    rows.set(key, next as Row)
    return next as Row
  }

  return {
    rows,
    findOne: vi.fn(async (filter: { key: string }) => rows.get(filter.key) ?? null),
    findOneAndUpdate: vi.fn(
      async (filter: { key: string; windowStart: { $gt: number } }, update: { $inc: { count: number } }) => {
        const row = rows.get(filter.key)
        if (!row || row.windowStart <= filter.windowStart.$gt) return null
        row.count += update.$inc.count
        return { ...row }
      },
    ),
    updateOne: vi.fn(
      async (
        filter: { key: string; windowStart?: { $lte: number } },
        update: Record<string, unknown>,
      ) => {
        const row = rows.get(filter.key)
        if (filter.windowStart && "$lte" in filter.windowStart) {
          if (row && row.windowStart > filter.windowStart.$lte) throw new Error("E11000 duplicate key")
          applySet(filter.key, update)
          return { matchedCount: row ? 1 : 0, upsertedCount: row ? 0 : 1 }
        }
        applySet(filter.key, update)
        return { matchedCount: 1, upsertedCount: 0 }
      },
    ),
  }
})

vi.mock("@/lib/db/collections", () => ({
  ensureIndexes: async () => undefined,
  rateLimitsCol: async () => database,
}))

import {
  consumeVerificationResend,
  getVerificationResendState,
  grantEmailChangeResendBudget,
  recordInitialVerificationSend,
  type VerificationResendIdentity,
} from "./verification-resend-store"
import { resetMemoryRateLimitForTests } from "./rate-limit"
import { VERIFICATION_RESEND_COOLDOWN_MS, VERIFICATION_RESEND_LOCK_MS } from "./verification-resend"

const T = 1_700_000_000_000
let now = T

const identity = (overrides: Partial<VerificationResendIdentity> = {}): VerificationResendIdentity => ({
  userId: "u1",
  email: "ada@example.com",
  device: "device-1",
  ...overrides,
})

beforeEach(() => {
  now = T
  database.rows.clear()
  vi.clearAllMocks()
  resetMemoryRateLimitForTests()
  vi.spyOn(Date, "now").mockImplementation(() => now)
})

afterEach(() => vi.restoreAllMocks())

describe("verification resend budget", () => {
  it("starts with a 3-minute cooldown after the first verification email", async () => {
    await recordInitialVerificationSend("u1", now)
    const during = await getVerificationResendState(identity(), now)
    expect(during).toMatchObject({ canResend: false, reason: "cooldown", remaining: 3 })

    now += VERIFICATION_RESEND_COOLDOWN_MS + 1
    const after = await getVerificationResendState(identity(), now)
    expect(after).toMatchObject({ canResend: true, remaining: 3 })
  })

  it("allows three resends and then locks the account, address and device", async () => {
    await recordInitialVerificationSend("u1", now)
    now += VERIFICATION_RESEND_COOLDOWN_MS + 1

    const first = await consumeVerificationResend(identity(), now)
    expect(first.ok).toBe(true)
    expect(first.state.remaining).toBe(2)

    now += VERIFICATION_RESEND_COOLDOWN_MS + 1
    const second = await consumeVerificationResend(identity(), now)
    expect(second.ok).toBe(true)
    expect(second.state.remaining).toBe(1)

    now += VERIFICATION_RESEND_COOLDOWN_MS + 1
    const third = await consumeVerificationResend(identity(), now)
    expect(third.ok).toBe(true)
    expect(third.state.remaining).toBe(0)
    expect(third.state.lockedUntil).toBe(now + VERIFICATION_RESEND_LOCK_MS)

    const fourth = await consumeVerificationResend(identity(), now + 1)
    expect(fourth.ok).toBe(false)
    expect(fourth.state).toMatchObject({ canResend: false, reason: "locked", remaining: 0 })

    const otherDevice = await consumeVerificationResend(identity({ device: "device-2" }), now + 1)
    expect(otherDevice.ok).toBe(false)
  })

  it("allows a new send once the 24-hour lock has passed", async () => {
    await recordInitialVerificationSend("u1", now)
    now += VERIFICATION_RESEND_COOLDOWN_MS + 1
    for (let index = 0; index < 3; index++) {
      await consumeVerificationResend(identity(), now)
      now += VERIFICATION_RESEND_COOLDOWN_MS + 1
    }

    const locked = await consumeVerificationResend(identity(), now)
    expect(locked.ok).toBe(false)

    now += VERIFICATION_RESEND_LOCK_MS + 1
    const afterLock = await consumeVerificationResend(identity(), now)
    expect(afterLock.ok).toBe(true)
    expect(afterLock.state.remaining).toBe(2)
  })

  it("carries the usage through an email change and grants at most two extra attempts", async () => {
    await recordInitialVerificationSend("u2", now)
    now += VERIFICATION_RESEND_COOLDOWN_MS + 1
    await consumeVerificationResend(identity({ userId: "u2" }), now)
    now += VERIFICATION_RESEND_COOLDOWN_MS + 1
    await consumeVerificationResend(identity({ userId: "u2" }), now)

    await grantEmailChangeResendBudget(
      { userId: "u2", email: "new@example.com", device: "device-1" },
      now,
    )

    const sameDevice = await getVerificationResendState(
      { userId: "u2", email: "new@example.com", device: "device-1" },
      now,
    )
    expect(sameDevice).toMatchObject({ canResend: false, reason: "cooldown", remaining: 1 })

    now += VERIFICATION_RESEND_COOLDOWN_MS + 1
    const otherDevice = await getVerificationResendState(
      { userId: "u2", email: "new@example.com", device: "device-2" },
      now,
    )
    expect(otherDevice).toMatchObject({ canResend: true, allowed: 3, remaining: 3 })
  })
})
