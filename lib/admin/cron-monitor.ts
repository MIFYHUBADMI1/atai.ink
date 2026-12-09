import "server-only"

import { ObjectId } from "mongodb"
import type { NextRequest } from "next/server"
import { cronAuthorized } from "@/lib/api/cron-auth"
import { requireAdmin } from "@/lib/auth/session"
import { cronRunsCol } from "@/lib/db/collections"
import { logger } from "@/lib/logging/logger"
import { cryptoId } from "@/lib/store/id"
import type { CronRunDoc, CronRunStatus } from "@/lib/types/cron"
import { classifyCronHealth, consecutiveFailures, successRate } from "./cron-health"
import { CRON_JOBS, cronJobById } from "./cron-jobs"
import type { CronJobView, CronMonitorData, CronRunView } from "./cron-types"

const MAX_RESULT_CHARS = 12_000
const MAX_ERROR_CHARS = 1_000
const MAX_STACK_CHARS = 6_000
const RUN_RETENTION_MS = 180 * 24 * 60 * 60 * 1000
/** Every cron route declares maxDuration <= 300s; a run older than this is dead. */
const STALE_RUN_MS = 15 * 60 * 1000

function truncate(value: string, max: number): { text: string; truncated: boolean } {
  if (value.length <= max) return { text: value, truncated: false }
  return { text: `${value.slice(0, max)}\n… [truncated ${value.length - max} characters]`, truncated: true }
}

function messageFromResponse(text: string, status: number): string {
  try {
    const parsed = JSON.parse(text) as { error?: { message?: unknown }; message?: unknown }
    const message = parsed.error?.message ?? parsed.message
    if (typeof message === "string" && message.trim()) return message.trim().slice(0, MAX_ERROR_CHARS)
  } catch {
    // A non-JSON error body is still useful, but only as a short excerpt.
  }
  const excerpt = text.replace(/\s+/g, " ").trim().slice(0, MAX_ERROR_CHARS)
  return excerpt || `HTTP ${status}`
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message.replace(/\s+/g, " ").slice(0, MAX_ERROR_CHARS)
  return String(error).replace(/\s+/g, " ").slice(0, MAX_ERROR_CHARS)
}

/** Never let an unauthenticated probe create a monitoring row. */
async function authorizedForRecording(request: NextRequest): Promise<boolean> {
  if (cronAuthorized(request)) return true
  try {
    await requireAdmin()
    return true
  } catch {
    return false
  }
}

async function startRun(input: {
  id: string
  jobId: string
  path: string
  trigger: CronRunDoc["trigger"]
  method: string
  startedAt: number
}): Promise<void> {
  const col = await cronRunsCol()
  await col.insertOne({
    _id: new ObjectId(),
    id: input.id,
    jobId: input.jobId,
    path: input.path,
    trigger: input.trigger,
    method: input.method,
    status: "running",
    startedAt: input.startedAt,
    createdAt: input.startedAt,
    expiresAt: new Date(input.startedAt + RUN_RETENTION_MS),
  })
}

async function finishRun(input: {
  id: string
  startedAt: number
  status: "success" | "failed"
  httpStatus: number
  resultText: string
  resultTruncated: boolean
  error?: string
}): Promise<void> {
  const completedAt = Date.now()
  const col = await cronRunsCol()
  await col.updateOne(
    { id: input.id },
    {
      $set: {
        status: input.status,
        completedAt,
        durationMs: completedAt - input.startedAt,
        httpStatus: input.httpStatus,
        resultText: input.resultText,
        resultTruncated: input.resultTruncated,
        ...(input.error ? { error: input.error } : {}),
      },
    },
  )
}

async function failRun(input: { id: string; startedAt: number; error: unknown }): Promise<void> {
  const completedAt = Date.now()
  const error = errorMessage(input.error)
  const stack = input.error instanceof Error && input.error.stack ? truncate(input.error.stack, MAX_STACK_CHARS).text : undefined
  const col = await cronRunsCol()
  await col.updateOne(
    { id: input.id },
    {
      $set: {
        status: "failed",
        completedAt,
        durationMs: completedAt - input.startedAt,
        error,
        ...(stack ? { errorStack: stack } : {}),
      },
    },
  )
}

/**
 * Record one invocation of a scheduled job. The wrapper is deliberately
 * best-effort: a monitoring write must never stop the job itself.
 */
export function withCronMonitoring(
  jobId: string,
  handler: (request: NextRequest) => Promise<Response>,
): (request: NextRequest) => Promise<Response> {
  return async (request) => {
    const startedAt = Date.now()
    const id = `cronrun_${cryptoId()}`
    const job = cronJobById(jobId)
    const path = job?.path ?? new URL(request.url).pathname
    const trigger = cronAuthorized(request) ? "cron" : "admin"
    const shouldRecord = await authorizedForRecording(request)
    let recorded = false
    if (shouldRecord) {
      try {
        await startRun({ id, jobId, path, trigger, method: request.method, startedAt })
        recorded = true
      } catch (error) {
        logger.warn("admin.cron", "could not record cron start", {
          jobId,
          message: errorMessage(error),
        })
      }
    }

    try {
      const response = await handler(request)
      if (recorded) {
        try {
          const body = await response.clone().text()
          const result = truncate(body, MAX_RESULT_CHARS)
          const ok = response.status >= 200 && response.status < 400
          await finishRun({
            id,
            startedAt,
            status: ok ? "success" : "failed",
            httpStatus: response.status,
            resultText: result.text,
            resultTruncated: result.truncated,
            ...(ok ? {} : { error: messageFromResponse(body, response.status) }),
          })
        } catch (error) {
          logger.warn("admin.cron", "could not record cron result", {
            jobId,
            message: errorMessage(error),
          })
        }
      }
      return response
    } catch (error) {
      if (recorded) {
        try {
          await failRun({ id, startedAt, error })
        } catch (recordError) {
          logger.warn("admin.cron", "could not record cron failure", {
            jobId,
            message: errorMessage(recordError),
          })
        }
      }
      throw error
    }
  }
}

function toRunView(doc: CronRunDoc): CronRunView {
  return {
    id: doc.id,
    jobId: doc.jobId,
    jobName: cronJobById(doc.jobId)?.name ?? doc.jobId,
    path: doc.path,
    trigger: doc.trigger,
    method: doc.method,
    status: doc.status,
    startedAt: doc.startedAt,
    completedAt: doc.completedAt ?? null,
    durationMs: doc.durationMs ?? (doc.completedAt ? doc.completedAt - doc.startedAt : null),
    httpStatus: doc.httpStatus ?? null,
    resultText: doc.resultText ?? null,
    resultTruncated: doc.resultTruncated ?? false,
    error: doc.error ?? null,
    errorStack: doc.errorStack ?? null,
  }
}

interface GroupedRuns {
  _id: string
  latest: CronRunDoc
  lastSuccessAt: number | null
  lastFailureAt: number | null
  recentStatuses: CronRunStatus[]
}

/** A crashed function leaves its run `running` forever; close it on read. */
async function reconcileStaleRuns(now: number): Promise<void> {
  const col = await cronRunsCol()
  await col.updateMany(
    { status: "running", startedAt: { $lt: now - STALE_RUN_MS } },
    {
      $set: {
        status: "failed",
        completedAt: now,
        error: "No completion was recorded. The function likely timed out, crashed, or the deployment was replaced.",
      },
    },
  )
}

export async function getCronMonitorData(input: {
  limit?: number
  jobId?: string
  status?: string
} = {}): Promise<CronMonitorData> {
  const now = Date.now()
  await reconcileStaleRuns(now)

  const col = await cronRunsCol()
  const limit = Math.min(200, Math.max(1, input.limit ?? 60))
  const status: CronRunStatus | undefined =
    input.status === "running" || input.status === "success" || input.status === "failed" ? input.status : undefined
  const jobId = input.jobId && cronJobById(input.jobId) ? input.jobId : undefined
  const since = now - 24 * 60 * 60 * 1000

  const [grouped, runs, runs24h, failures24h, successes24h] = await Promise.all([
    col
      .aggregate<GroupedRuns>([
        { $sort: { startedAt: -1 } },
        {
          $group: {
            _id: "$jobId",
            latest: { $first: "$$ROOT" },
            lastSuccessAt: { $max: { $cond: [{ $eq: ["$status", "success"] }, "$startedAt", null] } },
            lastFailureAt: { $max: { $cond: [{ $eq: ["$status", "failed"] }, "$startedAt", null] } },
            recentStatuses: { $push: "$status" },
          },
        },
        {
          $project: {
            latest: 1,
            lastSuccessAt: 1,
            lastFailureAt: 1,
            recentStatuses: { $slice: ["$recentStatuses", 10] },
          },
        },
      ])
      .toArray(),
    col
      .find({ ...(jobId ? { jobId } : {}), ...(status ? { status } : {}) })
      .sort({ startedAt: -1 })
      .limit(limit)
      .toArray(),
    col.countDocuments({ startedAt: { $gte: since } }),
    col.countDocuments({ startedAt: { $gte: since }, status: "failed" }),
    col.countDocuments({ startedAt: { $gte: since }, status: "success" }),
  ])

  const groupedById = new Map(grouped.map((row) => [row._id, row]))
  const jobs: CronJobView[] = CRON_JOBS.map((job) => {
    const row = groupedById.get(job.id)
    const latestRun = row?.latest ? toRunView(row.latest) : null
    const health = classifyCronHealth({
      latestStatus: latestRun?.status,
      latestStartedAt: latestRun?.startedAt,
      lastSuccessAt: row?.lastSuccessAt ?? null,
      expectedEveryMs: job.expectedEveryMs,
      now,
    })
    return {
      ...job,
      latestRun,
      lastSuccessAt: row?.lastSuccessAt ?? null,
      lastFailureAt: row?.lastFailureAt ?? null,
      consecutiveFailures: consecutiveFailures(row?.recentStatuses ?? []),
      health,
    }
  })

  const count = (health: CronJobView["health"]) => jobs.filter((job) => job.health === health).length
  return {
    jobs,
    runs: runs.map(toRunView),
    summary: {
      totalJobs: jobs.length,
      healthy: count("healthy"),
      failing: count("failing"),
      stale: count("stale"),
      never: count("never"),
      running: count("running"),
      runs24h,
      failures24h,
      successRate24h: successRate(successes24h, failures24h),
    },
    config: {
      cronSecretConfigured: Boolean(process.env.CRON_SECRET),
      environment: process.env.VERCEL_ENV ?? process.env.NODE_ENV ?? "unknown",
    },
    generatedAt: now,
  }
}
