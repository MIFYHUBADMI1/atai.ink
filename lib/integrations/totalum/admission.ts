import "server-only"
import { randomUUID } from "node:crypto"
import type { Collection } from "mongodb"
import { getDb } from "@/lib/db/mongodb"
import { AppError } from "@/lib/errors"
import { logger } from "@/lib/logging/logger"

/**
 * Atai's Totalum admission gate.
 *
 * Totalum's `RATE_LIMITED` error means the account already has the maximum
 * number of prompts running at once. A launch or agent call returns as soon as
 * the prompt is accepted, so the lease must outlive the HTTP request: it is
 * held until the status route observes a terminal agent state, or until the
 * prompt lease expires (Totalum wraps a prompt up after about 40 minutes).
 *
 * A deploy is a short publish call, so it only holds a request lease.
 */

const DEFAULT_MAX_IN_FLIGHT = 6
const DEFAULT_PRIORITY_RESERVED = 2
const MAX_IN_FLIGHT_CEILING = 64
const REQUEST_LEASE_MS = 5 * 60_000
const PROMPT_LEASE_MS = 50 * 60_000
const WAIT_MS = 15_000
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
  projectId?: string
  expiresAt: Date
}

let indexes: Promise<unknown> | undefined

function envInt(name: string, fallback: number, min: number, max: number): number {
  const rawValue = process.env[name]
  if (!rawValue) return fallback
  const raw = Number(rawValue)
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
  const reserved = Math.min(limits.priorityReserved, Math.max(0, limits.maxInFlight - 1))
  const start = priority ? 0 : reserved
  return Array.from({ length: Math.max(0, limits.maxInFlight - start) }, (_, i) => start + i)
}

function isDuplicateKey(error: unknown): boolean {
  return Boolean(error && typeof error === "object" && "code" in error && error.code === 11000)
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function admissionCollection(): Promise<Collection<AdmissionDoc>> {
  const col = (await getDb()).collection<AdmissionDoc>("totalum_admissions")
  indexes ??= col
    .createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 })
    .catch((error) => {
      indexes = undefined
      throw error
    })
  await indexes
  return col
}

async function claimSlot(
  col: Collection<AdmissionDoc>,
  slot: number,
  owner: string,
  input: { userId: string; priority: boolean; kind: string; projectId?: string; leaseMs: number },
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
          expiresAt: new Date(now.getTime() + input.leaseMs),
          ...(input.projectId ? { projectId: input.projectId } : {}),
        },
        // A reused slot must not keep the previous lease's project id, or a
        // release for that old project would delete this new lease.
        ...(input.projectId ? {} : { $unset: { projectId: "" } }),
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
  projectId?: string
  holdForPrompt: boolean
}): Promise<() => Promise<void>> {
  const col = await admissionCollection()

  // Atai guarantees one active build per project. A lease left behind by a
  // previous run of this project would otherwise occupy a second slot for the
  // whole prompt window, so retire it before taking the new one.
  if (input.holdForPrompt && input.projectId) {
    await col.deleteMany({ projectId: input.projectId }).catch((error) => {
      logger.warn("totalum.admission", "could not retire a previous project lease", {
        projectId: input.projectId,
        message: (error as Error).message,
      })
    })
  }

  const limits = totalumAdmissionLimits()
  const slots = admissionSlots(input.priority, limits)
  const owner = randomUUID()
  const leaseMs = input.holdForPrompt ? PROMPT_LEASE_MS : REQUEST_LEASE_MS
  const deadline = Date.now() + WAIT_MS

  while (true) {
    for (const slot of slots) {
      const release = await claimSlot(col, slot, owner, { ...input, leaseMs })
      if (release) return release
    }
    if (Date.now() >= deadline) {
      const error = new AppError(
        "RATE_LIMITED",
        input.priority
          ? "The build engine is at capacity right now. Your priority request could not start — please try again in a moment."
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
 *
 * `holdForPrompt` keeps the lease after a successful call until the status
 * route releases it (or the prompt lease expires).
 */
export async function acquireTotalumAdmission(input: {
  userId?: string
  priority: boolean
  kind: string
  projectId?: string
  holdForPrompt?: boolean
}): Promise<() => Promise<void>> {
  if (!input.userId) return async () => {}
  try {
    return await acquireWithDb({
      userId: input.userId,
      priority: input.priority,
      kind: input.kind,
      projectId: input.projectId,
      holdForPrompt: input.holdForPrompt === true,
    })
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

/** Release a prompt lease once the build is terminal, stopped, or abandoned. */
export async function releaseTotalumAdmissionForProject(projectId: string | undefined): Promise<void> {
  if (!projectId) return
  try {
    const col = await admissionCollection()
    await col.deleteMany({ projectId })
  } catch (error) {
    logger.warn("totalum.admission", "could not release the project lease", {
      projectId,
      message: (error as Error).message,
    })
  }
}

/**
 * Re-acquire a prompt lease after a reconciled launch. The provider call may
 * have failed on our side while Totalum accepted it, so the original
 * `withTotalumCall` released the lease. Best-effort: a full pool must not turn
 * a build that already started into a failed request.
 */
export async function holdTotalumPromptLease(input: {
  userId?: string
  priority: boolean
  kind: string
  projectId: string
}): Promise<void> {
  try {
    await acquireTotalumAdmission({ ...input, holdForPrompt: true })
  } catch (error) {
    logger.warn("totalum.admission", "could not re-acquire a lease for a reconciled launch", {
      projectId: input.projectId,
      message: (error as Error).message,
    })
  }
}
