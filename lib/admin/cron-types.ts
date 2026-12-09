import type { CronJobDefinition } from "./cron-jobs"
import type { CronHealth } from "./cron-health"
import type { CronRunStatus, CronTrigger } from "@/lib/types/cron"

export interface CronRunView {
  id: string
  jobId: string
  jobName: string
  path: string
  trigger: CronTrigger
  method: string
  status: CronRunStatus
  startedAt: number
  completedAt: number | null
  durationMs: number | null
  httpStatus: number | null
  resultText: string | null
  resultTruncated: boolean
  error: string | null
  errorStack: string | null
}

export interface CronJobView extends CronJobDefinition {
  latestRun: CronRunView | null
  lastSuccessAt: number | null
  lastFailureAt: number | null
  consecutiveFailures: number
  health: CronHealth
}

export interface CronSummary {
  totalJobs: number
  healthy: number
  failing: number
  stale: number
  never: number
  running: number
  runs24h: number
  failures24h: number
  successRate24h: number | null
}

export interface CronMonitorConfig {
  cronSecretConfigured: boolean
  environment: string
}

export interface CronMonitorData {
  jobs: CronJobView[]
  runs: CronRunView[]
  summary: CronSummary
  config: CronMonitorConfig
  generatedAt: number
}
