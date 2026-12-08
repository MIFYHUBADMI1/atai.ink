import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

interface Row {
  _id: string
  owner: string
  userId: string
  priority: boolean
  kind: string
  projectId?: string
  expiresAt: Date
}

const state = vi.hoisted(() => ({
  rows: new Map<string, Row>(),
  failReads: false,
}))

vi.mock("server-only", () => ({}))
vi.mock("@/lib/db/mongodb", () => ({
  getDb: vi.fn(async () => {
    if (state.failReads) throw new Error("database down")
    return {
      collection: () => ({
        createIndex: vi.fn(async () => "expiresAt_1"),
        findOneAndUpdate: vi.fn(async (filter: { _id: string; expiresAt: { $lte: Date } }, update: { $set: Row; $unset?: Record<string, ""> }, opts: { upsert?: boolean }) => {
          const current = state.rows.get(filter._id)
          const now = Date.now()
          const expired = current ? new Date(current.expiresAt).getTime() <= now : true
          if (current && !expired) return null
          if (!current && !opts.upsert) return null
          const next = { _id: filter._id, ...update.$set } as Row
          for (const key of Object.keys(update.$unset ?? {})) delete (next as unknown as Record<string, unknown>)[key]
          state.rows.set(filter._id, next)
          return next
        }),
        deleteOne: vi.fn(async (filter: { _id: string; owner: string }) => {
          const current = state.rows.get(filter._id)
          if (current?.owner === filter.owner) state.rows.delete(filter._id)
          return { deletedCount: 1 }
        }),
        deleteMany: vi.fn(async (filter: { projectId?: string }) => {
          let deleted = 0
          for (const [id, row] of state.rows) {
            if (filter.projectId && row.projectId === filter.projectId) {
              state.rows.delete(id)
              deleted += 1
            }
          }
          return { deletedCount: deleted }
        }),
      }),
    }
  }),
}))
vi.mock("@/lib/logging/logger", () => ({
  logger: { warn: vi.fn(), info: vi.fn(), error: vi.fn() },
}))

import { acquireTotalumAdmission, holdTotalumPromptLease, releaseTotalumAdmissionForProject } from "./admission"

beforeEach(() => {
  state.rows.clear()
  state.failReads = false
  vi.unstubAllEnvs()
})

afterEach(() => {
  vi.unstubAllEnvs()
})

describe("prompt leases", () => {
  it("keeps a project lease and releases it by project id", async () => {
    const release = await acquireTotalumAdmission({
      userId: "user-1",
      priority: true,
      kind: "launch",
      projectId: "project-1",
      holdForPrompt: true,
    })

    expect([...state.rows.values()]).toHaveLength(1)
    expect([...state.rows.values()][0]).toMatchObject({ projectId: "project-1", kind: "launch", userId: "user-1" })

    await releaseTotalumAdmissionForProject("project-1")
    expect(state.rows.size).toBe(0)

    // The stale release handle must not delete a newer lease.
    const next = await acquireTotalumAdmission({
      userId: "user-1",
      priority: true,
      kind: "launch",
      projectId: "project-1",
      holdForPrompt: true,
    })
    await release()
    expect(state.rows.size).toBe(1)
    await next()
    expect(state.rows.size).toBe(0)
  })

  it("retires a previous lease for the same project before taking a new one", async () => {
    await acquireTotalumAdmission({
      userId: "user-1",
      priority: true,
      kind: "launch",
      projectId: "project-1",
      holdForPrompt: true,
    })
    await acquireTotalumAdmission({
      userId: "user-1",
      priority: true,
      kind: "agent",
      projectId: "project-1",
      holdForPrompt: true,
    })

    expect(state.rows.size).toBe(1)
    expect([...state.rows.values()][0]).toMatchObject({ projectId: "project-1", kind: "agent" })
  })

  it("keeps normal traffic out of the reserved slots", async () => {
    vi.stubEnv("COMPUTE_TOTALUM_MAX_IN_FLIGHT", "2")
    vi.stubEnv("COMPUTE_PRIORITY_RESERVED_SLOTS", "1")

    await acquireTotalumAdmission({ userId: "priority", priority: true, kind: "launch", holdForPrompt: true })
    const normal = await acquireTotalumAdmission({ userId: "normal", priority: false, kind: "launch", holdForPrompt: true })

    const normalRow = [...state.rows.values()].find((row) => row.userId === "normal")
    expect(normalRow?._id).toBe("totalum:slot:1")
    await normal()
  })

  it("re-holds a lease for a reconciled launch without a release handle", async () => {
    await holdTotalumPromptLease({ userId: "user-1", priority: true, kind: "launch", projectId: "project-1" })
    expect(state.rows.size).toBe(1)
    expect([...state.rows.values()][0]).toMatchObject({ projectId: "project-1", kind: "launch" })
  })

  it("clears the previous project id when a slot is reused by a deploy", async () => {
    const first = await acquireTotalumAdmission({
      userId: "user-1",
      priority: true,
      kind: "launch",
      projectId: "project-1",
      holdForPrompt: true,
    })
    await first()

    await acquireTotalumAdmission({ userId: "user-2", priority: true, kind: "deploy" })
    const reused = [...state.rows.values()][0]
    expect(reused.projectId).toBeUndefined()

    await releaseTotalumAdmissionForProject("project-1")
    expect(state.rows.size).toBe(1)
  })

  it("releases a request lease immediately", async () => {
    const release = await acquireTotalumAdmission({ userId: "user-1", priority: false, kind: "deploy" })
    expect(state.rows.size).toBe(1)
    await release()
    expect(state.rows.size).toBe(0)
  })
})

describe("full pool", () => {
  it("returns a retryable 429 after the bounded wait instead of queueing forever", async () => {
    vi.useFakeTimers()
    try {
      vi.stubEnv("COMPUTE_TOTALUM_MAX_IN_FLIGHT", "1")
      vi.stubEnv("COMPUTE_PRIORITY_RESERVED_SLOTS", "0")
      await acquireTotalumAdmission({ userId: "user-1", priority: true, kind: "launch", holdForPrompt: true })
      const pending = acquireTotalumAdmission({ userId: "user-2", priority: true, kind: "launch", holdForPrompt: true })
      const rejected = expect(pending).rejects.toMatchObject({ code: "RATE_LIMITED", retryAfterSeconds: 10 })
      await vi.advanceTimersByTimeAsync(16_000)
      await rejected
    } finally {
      vi.useRealTimers()
    }
  })
})

describe("store failures", () => {
  it("fails open when the admission store is unreachable", async () => {
    state.failReads = true
    const release = await acquireTotalumAdmission({ userId: "user-1", priority: true, kind: "launch" })
    await expect(release()).resolves.toBeUndefined()
  })

  it("skips admission when there is no user, so scripts do not need a database", async () => {
    state.failReads = true
    const release = await acquireTotalumAdmission({ priority: true, kind: "launch" })
    await expect(release()).resolves.toBeUndefined()
  })

  it("ignores an empty project id when releasing", async () => {
    state.rows.set("x", {
      _id: "x", owner: "o", userId: "u", priority: false, kind: "launch", projectId: "p", expiresAt: new Date(),
    })
    await releaseTotalumAdmissionForProject(undefined)
    expect(state.rows.size).toBe(1)
  })
})
