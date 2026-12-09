import type { ObjectId } from "mongodb"

export type CronRunStatus = "running" | "success" | "failed"
export type CronTrigger = "cron" | "admin"

/**
 * One invocation of a scheduled job. The wrapper writes this before the job
 * starts and completes it after the response, so a run that never finishes is
 * still visible as `running` and can be reconciled as interrupted.
 */
export interface CronRunDoc {
  _id: ObjectId
  id: string
  jobId: string
  path: string
  trigger: CronTrigger
  method: string
  status: CronRunStatus
  startedAt: number
  completedAt?: number
  durationMs?: number
  httpStatus?: number
  /** Bounded response body: the values the job actually returned. */
  resultText?: string
  resultTruncated?: boolean
  error?: string
  errorStack?: string
  createdAt: number
  expiresAt: Date
}
