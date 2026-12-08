import "server-only"
import { randomUUID } from "node:crypto"
import type { Collection } from "mongodb"
import { getDb } from "@/lib/db/mongodb"
import { AppError } from "@/lib/errors"
import { logger } from "@/lib/logging/logger"

/**
 * Atai's Totalum admission gate.
 *
 * Totalum has no priority/queue-position parameter. Its account-level limit on
 * concurrent prompts is the queue boundary we can control, so this gate keeps
 * a small, configurable number of Atai submissions in flight and reserves a
 * slice of them for priority accounts. It never pre-empts a running provider
 * call and it fails open if the database is unavailable.
 */

const DEFAULT_MAX_IN_FLIGHT = 6
const DEFAULT_PRIORITY_RESERVED = 2
const MAX_IN_FLIGHT_CEILING = 64
const LEASE_MS = 5 * 60_000
const WAIT_MS = 8_000
const POLL_MS = 250

export interface TotalumAdmissionLimits {
  maxInFlight: number
  priorityReserved: number
}

interface AdmissionDoc {
  _id: string
  owner: string
  userId: string
  priority: boolean
  kind: string
  expiresAt: Date
}

let indexes: Promise<unknown> | undefined

function envInt(name: string, fallback: number, min: number, max: number): number {
  const raw = Number(process.env[name])
  if (!Number.isFinite(raw)) return fallback
  return Math.min(max, Math.max(min, Math.trunc(raw)))
}

export function totalumAdmissionLimits(): TotalumAdmissionLimits {
  const maxInFlight = envInt("COMPUTE_TOTALUM_MAX_IN_FLIGHT", DEFAULT_MAX_IN_FLIGHT, 1, MAX_IN_FLIGHT_CEILING)
  const priorityReserved = envInt(
    "COMPUTE_PRIORITY_RESERVED_SLOTS",
    DEFAULT_PRIORITY_RESERVED,
    0,
    Math.max(0, maxInFlight - 1),
  )
  return { maxInFlight, priorityReserved }
}

/** Priority may use every slot; normal traffic may not touch the reserved slice. */
export function admissionSlots(priority: boolean, limits: TotalumAdmissionLimits): number[] {
  const start = priority ? 0 : limits.priorityReserved
  return Array.from({ length: Math.max(0, limits.maxInFlight - start) }, (_, i) => start + i)
}

function isDuplicateKey(error: unknown): boolean {
  return Boolean(error && typeof error === "object" && "code" in error && error.code === 11000)
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function claimSlot(
  col: Collection<AdmissionDoc>,
  slot: number,
  owner: string,
  input: { userId: string; priority: boolean; kind: string },
): Promise<(() => Promise<void>) | null> {
  const id = `totalum:slot:${slot}`
  const now = new Date()
  try {
    const claimed = await col.findOneAndUpdate(
      { _id: id, expiresAt: { $lte: now } },
      {
        $set: {
          owner,
          userId: input.userId,
          priority: input.priority,
          kind: input.kind,
          expiresAt: new Date(now.getTime() + LEASE_MS),
        },
      },
      { upsert: true, returnDocument: "after" },
    )
    if (!claimed) return null
    let released = false
    return async () => {
      if (released) return
      released = true
      await col.deleteOne({ _id: id, owner })
    }
  } catch (error) {
    if (isDuplicateKey(error)) return null
    throw error
  }
}

async function acquireWithDb(input: {
  userId: string
  priority: boolean
  kind: string
}): Promise<() => Promise<void>> {
  const col = (await getDb()).collection<AdmissionDoc>("totalum_admissions")
  indexes ??= col
    .createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 })
    .catch((error) => {
      indexes = undefined
      throw error
    })
  await indexes

  const limits = totalumAdmissionLimits()
  const slots = admissionSlots(input.priority, limits)
  const owner = randomUUID()
  const deadline = Date.now() + WAIT_MS

  while (true) {
    for (const slot of slots) {
      const release = await claimSlot(col, slot, owner, input)
      if (release) return release
    }
    if (Date.now() >= deadline) {
      const error = new AppError(
        "RATE_LIMITED",
        input.priority
          ? "The build engine is at capacity right now. Your priority request is queued — please try again in a moment."
          : "The build engine is at capacity right now. Please try again in a moment.",
      )
      error.retryAfterSeconds = 10
      throw error
    }
    await sleep(POLL_MS)
  }
}

/**
 * Acquire one Totalum submission slot. No `userId` means a test/script call:
 * admission is skipped rather than inventing an owner.
 */
export async function acquireTotalumAdmission(input: {
  userId?: string
  priority: boolean
  kind: string
}): Promise<() => Promise<void>> {
  if (!input.userId) return async () => {}
  try {
    return await acquireWithDb({ userId: input.userId, priority: input.priority, kind: input.kind })
  } catch (error) {
    if (error instanceof AppError) throw error
    logger.warn("totalum.admission", "admission store unavailable; allowing the call", {
      userId: input.userId,
      kind: input.kind,
      message: (error as Error).message,
    })
    return async () => {}
  }
}
