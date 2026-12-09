import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { describe, expect, it } from "vitest"
import { CRON_JOBS } from "./cron-jobs"

interface VercelConfig {
  crons?: Array<{ path: string; schedule: string }>
}

describe("cron job registry", () => {
  const config = JSON.parse(readFileSync(resolve(process.cwd(), "vercel.json"), "utf8")) as VercelConfig
  const crons = config.crons ?? []

  it("registers every scheduled path exactly once", () => {
    const paths = CRON_JOBS.map((job) => job.path)
    expect(new Set(paths).size).toBe(paths.length)
    expect(new Set(CRON_JOBS.map((job) => job.id)).size).toBe(CRON_JOBS.length)
    expect(paths.sort()).toEqual(crons.map((cron) => cron.path).sort())
  })

  it("keeps each schedule in sync with vercel.json", () => {
    for (const cron of crons) {
      const job = CRON_JOBS.find((candidate) => candidate.path === cron.path)
      expect(job?.schedule, cron.path).toBe(cron.schedule)
    }
  })

  it("wraps every scheduled route with its monitoring id", () => {
    for (const job of CRON_JOBS) {
      const source = readFileSync(resolve(process.cwd(), "app", job.path.slice(1), "route.ts"), "utf8")
      expect(source, job.path).toContain(`withCronMonitoring("${job.id}"`)
    }
  })

  it("gives every job an operator destination and a positive interval", () => {
    for (const job of CRON_JOBS) {
      expect(job.expectedEveryMs, job.id).toBeGreaterThan(0)
      expect(job.adminHref.startsWith("/"), job.id).toBe(true)
      expect(job.whatToCheck.length, job.id).toBeGreaterThan(20)
      expect(job.path.startsWith("/api/admin/"), job.id).toBe(true)
    }
  })
})
