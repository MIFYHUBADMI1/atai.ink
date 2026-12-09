import type { CronRunStatus } from "@/lib/types/cron"

export type CronHealth = "healthy" | "failing" | "stale" | "never" | "running"

export const CRON_STALE_GRACE_MS = 60 * 60 * 1000

/** A job is stale after two missed expected intervals plus an hour of grace. */
export function staleAfterMs(expectedEveryMs: number): number {
  return expectedEveryMs * 2 + CRON_STALE_GRACE_MS
}

export function classifyCronHealth(input: {
  latestStatus?: CronRunStatus
  latestStartedAt?: number
  lastSuccessAt?: number | null
  expectedEveryMs: number
  now: number
}): CronHealth {
  if (!input.latestStatus) return "never"
  if (input.latestStatus === "running") return "running"
  if (input.latestStatus === "failed") return "failing"
  if (!input.lastSuccessAt) return "failing"
  if (input.latestStartedAt && input.now - input.latestStartedAt > staleAfterMs(input.expectedEveryMs)) {
    return "stale"
  }
  return "healthy"
}

/** Recent statuses arrive newest-first. A successful run clears the streak. */
export function consecutiveFailures(statuses: readonly CronRunStatus[]): number {
  let count = 0
  for (const status of statuses) {
    if (status !== "failed") break
    count += 1
  }
  return count
}

export function successRate(completed: number, failed: number): number | null {
  const total = completed + failed
  if (total === 0) return null
  return Math.round((completed / total) * 1000) / 10
}
