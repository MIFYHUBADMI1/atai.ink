import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const database = vi.hoisted(() => {
  type Row = {
    key: string
    count: number
    windowStart: number
    expiresAt: Date
  }
  const rows = new Map<string, Row>()

  function applySet(key: string, update: Record<string, unknown>) {
    const existing = rows.get(key)
    const next: Record<string, unknown> = { ...(existing ?? { key }), ...(update.$set as object) }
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
  consumeEmailChangeRequest,
  getEmailChangeState,
  EMAIL_CHANGE_COOLDOWN_MS,
  EMAIL_CHANGE_LIMIT,
  type EmailChangeIdentity,
} from "./email-change-limit"
import { resetMemoryRateLimitForTests } from "./rate-limit"
import { emailChangeUiState } from "@/lib/settings/email-change-ui"

const T = 1_700_000_000_000
let now = T

const identity = (overrides: Partial<EmailChangeIdentity> = {}): EmailChangeIdentity => ({
  userId: "u1",
  email: "new@example.com",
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

describe("change-email send budget", () => {
  it("starts ready with three attempts", async () => {
    const state = await getEmailChangeState(identity(), now)
    expect(state).toMatchObject({ canRequest: true, reason: "ready", allowed: 3, remaining: 3, used: 0 })
  })

  it("enforces the 3-minute cooldown", async () => {
    await consumeEmailChangeRequest(identity(), now)
    const blocked = await getEmailChangeState(identity(), now)
    expect(blocked).toMatchObject({ canRequest: false, reason: "cooldown", remaining: 2 })
    expect(blocked.retryAfterSeconds).toBe(EMAIL_CHANGE_COOLDOWN_MS / 1000)

    now += EMAIL_CHANGE_COOLDOWN_MS + 1
    expect(await getEmailChangeState(identity(), now)).toMatchObject({ canRequest: true, remaining: 2 })
  })

  it("allows three changes per account in 24 hours", async () => {
    const first = await consumeEmailChangeRequest(
      identity({ email: "a@example.com", device: "d1" }),
      now,
    )
    expect(first.ok).toBe(true)
    now += EMAIL_CHANGE_COOLDOWN_MS + 1

    const second = await consumeEmailChangeRequest(
      identity({ email: "b@example.com", device: "d2" }),
      now,
    )
    expect(second.ok).toBe(true)
    now += EMAIL_CHANGE_COOLDOWN_MS + 1

    const third = await consumeEmailChangeRequest(
      identity({ email: "c@example.com", device: "d3" }),
      now,
    )
    expect(third.ok).toBe(true)
    expect(third.state).toMatchObject({ canRequest: false, remaining: 0 })

    now += EMAIL_CHANGE_COOLDOWN_MS + 1
    expect(await getEmailChangeState(identity(), now)).toMatchObject({
      reason: "limit",
      remaining: 0,
    })

    const fourth = await consumeEmailChangeRequest(
      identity({ email: "d@example.com", device: "d4" }),
      now,
    )
    expect(fourth.ok).toBe(false)
    expect(fourth.state.message).toContain("too many email changes")
  })

  it("caps one recipient address across accounts", async () => {
    for (let index = 0; index < EMAIL_CHANGE_LIMIT; index++) {
      const result = await consumeEmailChangeRequest(
        identity({
          userId: `user-${index}`,
          email: "victim@example.com",
          device: `device-${index}`,
        }),
        now,
      )
      expect(result.ok).toBe(true)
    }

    const fourth = await consumeEmailChangeRequest(
      identity({ userId: "user-4", email: "victim@example.com", device: "device-4" }),
      now,
    )
    expect(fourth.ok).toBe(false)
    expect(fourth.state.reason).toBe("limit")
    expect(fourth.state.message).toContain("received too many confirmation emails")
  })

  it("caps one device across accounts", async () => {
    for (let index = 0; index < EMAIL_CHANGE_LIMIT; index++) {
      const result = await consumeEmailChangeRequest(
        identity({
          userId: `user-${index}`,
          email: `person-${index}@example.com`,
          device: "shared-device",
        }),
        now,
      )
      expect(result.ok).toBe(true)
    }

    const fourth = await consumeEmailChangeRequest(
      identity({ userId: "user-4", email: "person-4@example.com", device: "shared-device" }),
      now,
    )
    expect(fourth.ok).toBe(false)
    expect(fourth.state.reason).toBe("limit")
    expect(fourth.state.message).toContain("from this device")
  })

  it("ignores the recipient bucket when the page has no address yet", async () => {
    const state = await getEmailChangeState(identity({ email: null }), now)
    expect(state).toMatchObject({ canRequest: true, allowed: 3, remaining: 3 })
  })
})

describe("emailChangeUiState", () => {
  it("keeps the button usable until the state arrives", () => {
    expect(emailChangeUiState(null, now)).toMatchObject({ enabled: true, label: "Change email" })
  })

  it("counts down a cooldown", async () => {
    await consumeEmailChangeRequest(identity(), now)
    const state = await getEmailChangeState(identity(), now)
    expect(emailChangeUiState(state, now)).toMatchObject({
      enabled: false,
      label: "Change email in 3:00",
    })
  })

  it("locks the button when the cap is reached", async () => {
    for (let index = 0; index < EMAIL_CHANGE_LIMIT; index++) {
      await consumeEmailChangeRequest(identity(), now)
      now += EMAIL_CHANGE_COOLDOWN_MS + 1
    }
    const state = await getEmailChangeState(identity(), now)
    const ui = emailChangeUiState(state, now)
    expect(ui.enabled).toBe(false)
    expect(ui.tone).toBe("locked")
    expect(ui.label).toContain("Email changes locked")
  })

  it("re-enables when a stored cooldown has expired", async () => {
    await consumeEmailChangeRequest(identity(), now)
    const state = await getEmailChangeState(identity(), now)
    expect(emailChangeUiState(state, now).enabled).toBe(false)
    expect(emailChangeUiState(state, now + EMAIL_CHANGE_COOLDOWN_MS + 1)).toMatchObject({
      enabled: true,
      label: "Change email",
    })
  })

  it("re-enables when a stored 24-hour cap has expired", async () => {
    for (let index = 0; index < EMAIL_CHANGE_LIMIT; index++) {
      await consumeEmailChangeRequest(identity(), now)
      now += EMAIL_CHANGE_COOLDOWN_MS + 1
    }
    const state = await getEmailChangeState(identity(), now)
    expect(emailChangeUiState(state, now).enabled).toBe(false)
    expect(emailChangeUiState(state, state.nextRequestAt! + 1)).toMatchObject({
      enabled: true,
      label: "Change email",
    })
  })
})
