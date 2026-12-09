"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import useSWR from "swr"
import {
  AlertTriangle,
  CheckCircle2,
  Clock3,
  Copy,
  ExternalLink,
  Loader2,
  Play,
  RefreshCw,
  ShieldAlert,
  TerminalSquare,
  XCircle,
} from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import type { CronHealth } from "@/lib/admin/cron-health"
import type { CronJobView, CronMonitorData, CronRunView } from "@/lib/admin/cron-types"
import { jsonFetcher } from "@/lib/client/api"
import { cn } from "@/lib/utils"
import { toast } from "sonner"

const HEALTH_META: Record<CronHealth, { label: string; className: string; icon: React.ElementType }> = {
  healthy: { label: "Healthy", className: "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400", icon: CheckCircle2 },
  failing: { label: "Failing", className: "border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-400", icon: XCircle },
  stale: { label: "Stale", className: "border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400", icon: Clock3 },
  running: { label: "Running", className: "border-sky-500/30 bg-sky-500/10 text-sky-600 dark:text-sky-400", icon: Loader2 },
  never: { label: "Never run", className: "border-border bg-muted/40 text-muted-foreground", icon: AlertTriangle },
}

const RUN_STATUS_META: Record<string, { label: string; className: string }> = {
  success: { label: "Success", className: "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" },
  failed: { label: "Failed", className: "border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-400" },
  running: { label: "Running", className: "border-sky-500/30 bg-sky-500/10 text-sky-600 dark:text-sky-400" },
}

const HEALTH_ORDER: Record<CronHealth, number> = { failing: 0, stale: 1, running: 2, never: 3, healthy: 4 }

function formatDateTime(ts: number): string {
  return new Date(ts).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  })
}

function timeAgo(ts: number): string {
  const seconds = Math.floor((Date.now() - ts) / 1000)
  if (seconds < 60) return "just now"
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  return `${days}d ago`
}

function duration(ms: number | null): string {
  if (ms === null) return "—"
  if (ms < 1_000) return `${ms}ms`
  if (ms < 60_000) return `${(ms / 1_000).toFixed(1)}s`
  return `${Math.floor(ms / 60_000)}m ${Math.round((ms % 60_000) / 1_000)}s`
}

function prettyResult(text: string | null): string {
  if (!text) return "No response body was recorded."
  try {
    return JSON.stringify(JSON.parse(text), null, 2)
  } catch {
    return text
  }
}

function errorFromBody(text: string): string | null {
  try {
    const parsed = JSON.parse(text) as { error?: { message?: unknown }; message?: unknown }
    const message = parsed.error?.message ?? parsed.message
    return typeof message === "string" && message.trim() ? message : null
  } catch {
    return null
  }
}

function HealthBadge({ health }: { health: CronHealth }) {
  const meta = HEALTH_META[health]
  const Icon = meta.icon
  return (
    <Badge variant="outline" className={cn("gap-1", meta.className)}>
      <Icon className={cn("size-3", health === "running" && "animate-spin")} />
      {meta.label}
    </Badge>
  )
}

function RunStatusBadge({ status }: { status: string }) {
  const meta = RUN_STATUS_META[status] ?? RUN_STATUS_META.running
  return (
    <Badge variant="outline" className={meta.className}>
      {meta.label}
    </Badge>
  )
}

function Meta({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="min-w-0">
      <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground">{label}</p>
      <p className={cn("mt-0.5 truncate text-xs", mono && "font-mono")} title={value}>
        {value}
      </p>
    </div>
  )
}

export default function AdminCronPage() {
  const [jobFilter, setJobFilter] = useState("all")
  const [statusFilter, setStatusFilter] = useState("all")
  const [runningJobId, setRunningJobId] = useState<string | null>(null)
  const [selectedJob, setSelectedJob] = useState<CronJobView | null>(null)
  const [selectedRun, setSelectedRun] = useState<CronRunView | null>(null)

  const url = useMemo(() => {
    const params = new URLSearchParams({ limit: "100" })
    if (jobFilter !== "all") params.set("jobId", jobFilter)
    if (statusFilter !== "all") params.set("status", statusFilter)
    return `/api/admin/cron?${params}`
  }, [jobFilter, statusFilter])

  const { data, error, isLoading, isValidating, mutate } = useSWR<CronMonitorData>(url, jsonFetcher, {
    refreshInterval: 30_000,
    revalidateOnFocus: true,
  })

  const jobs = useMemo(
    () => [...(data?.jobs ?? [])].sort((a, b) => HEALTH_ORDER[a.health] - HEALTH_ORDER[b.health] || a.name.localeCompare(b.name)),
    [data?.jobs],
  )

  async function runJob(job: CronJobView) {
    setRunningJobId(job.id)
    try {
      const response = await fetch(job.path, {
        method: "GET",
        credentials: "include",
        cache: "no-store",
        headers: { accept: "application/json" },
      })
      const text = await response.text()
      if (!response.ok) throw new Error(errorFromBody(text) ?? `HTTP ${response.status}`)
      toast.success(`${job.name} finished.`)
    } catch (runError) {
      toast.error(runError instanceof Error ? runError.message : `${job.name} failed.`)
    } finally {
      setRunningJobId(null)
      try {
        const next = await mutate()
        if (selectedJob) {
          const updated = next?.jobs.find((candidate) => candidate.id === selectedJob.id)
          if (updated) setSelectedJob(updated)
        }
      } catch {
        // The run itself already answered; a failed refresh is not a run failure.
      }
    }
  }

  async function copyText(value: string, label: string) {
    try {
      await navigator.clipboard.writeText(value)
      toast.success(`${label} copied.`)
    } catch {
      toast.error("Could not copy to the clipboard.")
    }
  }

  if (isLoading) {
    return (
      <main className="flex min-h-[60vh] items-center justify-center">
        <Loader2 className="size-6 animate-spin text-primary" />
      </main>
    )
  }

  if (error || !data) {
    return (
      <main className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6">
        <div className="rounded-2xl border border-destructive/30 bg-destructive/5 p-8 text-center">
          <AlertTriangle className="mx-auto mb-3 size-8 text-destructive" />
          <h2 className="text-lg font-semibold">Could not load scheduled jobs</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {error instanceof Error ? error.message : "The monitoring endpoint did not answer."}
          </p>
          <Button variant="outline" size="sm" className="mt-4" onClick={() => void mutate()}>
            Try again
          </Button>
        </div>
      </main>
    )
  }

  const attention = data.summary.failing + data.summary.stale
  const neverRun = data.summary.never

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-muted-foreground">Admin · Operate</p>
          <h2 className="mt-1 text-2xl font-semibold tracking-tight">Scheduled jobs</h2>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            Every cron route, the values it returned, and the first place to look when it fails.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground">
            {isValidating ? "Refreshing…" : `Updated ${timeAgo(data.generatedAt)}`}
          </span>
          <Button variant="outline" size="sm" onClick={() => void mutate()} disabled={isValidating}>
            {isValidating ? <Loader2 className="animate-spin" /> : <RefreshCw />}
            Refresh
          </Button>
        </div>
      </header>

      {!data.config.cronSecretConfigured ? (
        <div className="mt-5 flex items-start gap-3 rounded-xl border border-red-500/30 bg-red-500/5 p-4">
          <ShieldAlert className="mt-0.5 size-4 shrink-0 text-red-600 dark:text-red-400" />
          <div>
            <p className="text-sm font-medium">CRON_SECRET is not configured</p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Vercel Cron requests will be rejected before a job runs. Set <code className="font-mono">CRON_SECRET</code> in
              this environment, then redeploy. The page still records admin-triggered runs.
            </p>
          </div>
        </div>
      ) : null}

      <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="py-4">
            <p className="text-xs text-muted-foreground">Scheduled jobs</p>
            <p className="mt-1 text-2xl font-semibold">{data.summary.totalJobs}</p>
            <p className="mt-1 text-xs text-muted-foreground">
              {data.config.environment} · {data.summary.never} never run
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="py-4">
            <p className="text-xs text-muted-foreground">Healthy</p>
            <p className="mt-1 text-2xl font-semibold text-emerald-600 dark:text-emerald-400">{data.summary.healthy}</p>
            <p className="mt-1 text-xs text-muted-foreground">
              {data.summary.running > 0 ? `${data.summary.running} running now` : "No job running now"}
            </p>
          </CardContent>
        </Card>
        <Card className={attention > 0 ? "border-red-500/30" : undefined}>
          <CardContent className="py-4">
            <p className="text-xs text-muted-foreground">Need attention</p>
            <p className={cn("mt-1 text-2xl font-semibold", attention > 0 && "text-red-600 dark:text-red-400")}>{attention}</p>
            <p className="mt-1 text-xs text-muted-foreground">
              {data.summary.failing} failing · {data.summary.stale} stale
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="py-4">
            <p className="text-xs text-muted-foreground">24h success rate</p>
            <p className="mt-1 text-2xl font-semibold">
              {data.summary.successRate24h === null ? "—" : `${data.summary.successRate24h}%`}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {data.summary.runs24h} runs · {data.summary.failures24h} failed
            </p>
          </CardContent>
        </Card>
      </div>

      {neverRun === data.summary.totalJobs ? (
        <div className="mt-5 rounded-xl border border-border bg-muted/30 p-4 text-sm text-muted-foreground">
          No run has been recorded yet. The first scheduled invocation will appear here; you can also run any job now to
          verify the route and its credentials.
        </div>
      ) : null}

      <section className="mt-8">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold">Job health</h3>
            <p className="text-xs text-muted-foreground">Sorted by what needs attention first.</p>
          </div>
        </div>
        <div className="mt-3 grid gap-3 lg:grid-cols-2">
          {jobs.map((job) => {
            const latest = job.latestRun
            const busy = runningJobId === job.id
            return (
              <Card
                key={job.id}
                className={cn(
                  "border-l-2",
                  job.health === "failing" && "border-l-red-500/70",
                  job.health === "stale" && "border-l-amber-500/70",
                  job.health === "running" && "border-l-sky-500/70",
                  job.health === "healthy" && "border-l-emerald-500/60",
                  job.health === "never" && "border-l-border",
                )}
              >
                <CardContent className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="text-sm font-semibold">{job.name}</h4>
                        <HealthBadge health={job.health} />
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">{job.description}</p>
                    </div>
                    <Badge variant="secondary" className="shrink-0">
                      {job.category}
                    </Badge>
                  </div>

                  <div className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-4">
                    <Meta label="Schedule" value={job.schedule} mono />
                    <Meta label="Last run" value={latest ? timeAgo(latest.startedAt) : "Never"} />
                    <Meta label="Duration" value={duration(latest?.durationMs ?? null)} />
                    <Meta label="Last success" value={job.lastSuccessAt ? timeAgo(job.lastSuccessAt) : "Never"} />
                  </div>

                  <p className="break-all font-mono text-[11px] text-muted-foreground">{job.path}</p>

                  {latest?.error ? (
                    <div className="rounded-lg border border-red-500/20 bg-red-500/5 p-2.5">
                      <p className="line-clamp-3 text-xs text-red-700 dark:text-red-300">{latest.error}</p>
                      {job.consecutiveFailures > 1 ? (
                        <p className="mt-1 text-[11px] text-muted-foreground">{job.consecutiveFailures} consecutive failures</p>
                      ) : null}
                    </div>
                  ) : null}

                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      size="sm"
                      onClick={() => void runJob(job)}
                      loading={busy}
                      disabled={Boolean(runningJobId)}
                    >
                      {!busy ? <Play /> : null}
                      Run now
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => setSelectedJob(job)}>
                      Inspect
                    </Button>
                    <Button variant="ghost" size="sm" render={<Link href={job.adminHref} />}>
                      Open area
                      <ExternalLink />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )
          })}
        </div>
      </section>

      <section className="mt-8">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h3 className="text-sm font-semibold">Recent runs</h3>
            <p className="text-xs text-muted-foreground">Returned values and errors are kept for 180 days.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <select
              value={jobFilter}
              onChange={(event) => setJobFilter(event.target.value)}
              className="h-8 rounded-lg border border-input bg-background px-2 text-xs"
              aria-label="Filter by job"
            >
              <option value="all">All jobs</option>
              {data.jobs.map((job) => (
                <option key={job.id} value={job.id}>
                  {job.name}
                </option>
              ))}
            </select>
            <select
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              className="h-8 rounded-lg border border-input bg-background px-2 text-xs"
              aria-label="Filter by status"
            >
              <option value="all">All statuses</option>
              <option value="success">Success</option>
              <option value="failed">Failed</option>
              <option value="running">Running</option>
            </select>
          </div>
        </div>

        <Card className="mt-3 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/40 text-left text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Started</th>
                  <th className="px-4 py-2.5 font-medium">Job</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                  <th className="px-4 py-2.5 font-medium">Trigger</th>
                  <th className="px-4 py-2.5 font-medium">Duration</th>
                  <th className="px-4 py-2.5 font-medium">HTTP</th>
                  <th className="px-4 py-2.5 text-right font-medium">Detail</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data.runs.map((run) => (
                  <tr key={run.id} className="hover:bg-accent/40">
                    <td className="whitespace-nowrap px-4 py-2.5 text-xs text-muted-foreground">
                      {formatDateTime(run.startedAt)}
                    </td>
                    <td className="px-4 py-2.5">
                      <p className="text-xs font-medium">{run.jobName}</p>
                      <p className="font-mono text-[10px] text-muted-foreground">{run.jobId}</p>
                    </td>
                    <td className="px-4 py-2.5">
                      <RunStatusBadge status={run.status} />
                    </td>
                    <td className="px-4 py-2.5">
                      <Badge variant="outline" className="text-[10px]">
                        {run.trigger} · {run.method}
                      </Badge>
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-xs">{duration(run.durationMs)}</td>
                    <td className="px-4 py-2.5 text-xs text-muted-foreground">{run.httpStatus ?? "—"}</td>
                    <td className="px-4 py-2.5 text-right">
                      <Button variant="ghost" size="xs" onClick={() => setSelectedRun(run)}>
                        View
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {data.runs.length === 0 ? (
            <div className="p-6 text-center text-sm text-muted-foreground">No runs match this filter.</div>
          ) : null}
        </Card>
      </section>

      <Dialog open={Boolean(selectedJob)} onOpenChange={(open) => !open && setSelectedJob(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          {selectedJob ? (
            <>
              <DialogHeader>
                <div className="flex flex-wrap items-center gap-2">
                  <DialogTitle>{selectedJob.name}</DialogTitle>
                  <HealthBadge health={selectedJob.health} />
                  <Badge variant="secondary">{selectedJob.category}</Badge>
                </div>
                <DialogDescription>{selectedJob.description}</DialogDescription>
              </DialogHeader>

              <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
                <Meta label="Schedule" value={selectedJob.schedule} mono />
                <Meta label="Last run" value={selectedJob.latestRun ? timeAgo(selectedJob.latestRun.startedAt) : "Never"} />
                <Meta label="Last success" value={selectedJob.lastSuccessAt ? timeAgo(selectedJob.lastSuccessAt) : "Never"} />
                <Meta label="Last failure" value={selectedJob.lastFailureAt ? timeAgo(selectedJob.lastFailureAt) : "Never"} />
                <Meta label="Failure streak" value={String(selectedJob.consecutiveFailures)} />
              </div>

              <div className="rounded-xl border border-border bg-muted/30 p-3">
                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground">What to check</p>
                <p className="mt-1 text-sm">{selectedJob.whatToCheck}</p>
              </div>

              <div className="rounded-xl border border-border p-3">
                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground">Route</p>
                <div className="mt-1 flex items-start gap-2">
                  <code className="min-w-0 flex-1 break-all font-mono text-xs">{selectedJob.path}</code>
                  <Button variant="ghost" size="icon-xs" onClick={() => void copyText(selectedJob.path, "Route")}>
                    <Copy />
                    <span className="sr-only">Copy route</span>
                  </Button>
                </div>
              </div>

              {selectedJob.latestRun?.error ? (
                <div className="rounded-xl border border-red-500/30 bg-red-500/5 p-3">
                  <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-red-600 dark:text-red-400">Latest error</p>
                  <p className="mt-1 text-sm text-red-700 dark:text-red-300">{selectedJob.latestRun.error}</p>
                </div>
              ) : null}

              <DialogFooter className="gap-2">
                <Button
                  size="sm"
                  onClick={() => void runJob(selectedJob)}
                  loading={runningJobId === selectedJob.id}
                  disabled={Boolean(runningJobId)}
                >
                  {runningJobId === selectedJob.id ? null : <Play />}
                  Run now
                </Button>
                {selectedJob.latestRun ? (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setSelectedRun(selectedJob.latestRun)
                      setSelectedJob(null)
                    }}
                  >
                    <TerminalSquare />
                    Latest run values
                  </Button>
                ) : null}
                <Button variant="outline" size="sm" render={<Link href={selectedJob.adminHref} />}>
                  Open area
                  <ExternalLink />
                </Button>
              </DialogFooter>
            </>
          ) : null}
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(selectedRun)} onOpenChange={(open) => !open && setSelectedRun(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
          {selectedRun ? (
            <>
              <DialogHeader>
                <div className="flex flex-wrap items-center gap-2">
                  <DialogTitle>{selectedRun.jobName}</DialogTitle>
                  <RunStatusBadge status={selectedRun.status} />
                  <Badge variant="outline" className="text-[10px]">
                    {selectedRun.trigger} · {selectedRun.method}
                  </Badge>
                </div>
                <DialogDescription>
                  {formatDateTime(selectedRun.startedAt)} · {duration(selectedRun.durationMs)} · HTTP{" "}
                  {selectedRun.httpStatus ?? "—"}
                </DialogDescription>
              </DialogHeader>

              {selectedRun.error ? (
                <div className="rounded-xl border border-red-500/30 bg-red-500/5 p-3">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-red-600 dark:text-red-400">Error</p>
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      onClick={() => void copyText(selectedRun.error ?? "", "Error")}
                    >
                      <Copy />
                      <span className="sr-only">Copy error</span>
                    </Button>
                  </div>
                  <p className="mt-1 text-sm text-red-700 dark:text-red-300">{selectedRun.error}</p>
                  {selectedRun.errorStack ? (
                    <details className="mt-2">
                      <summary className="cursor-pointer text-xs text-muted-foreground">Stack trace</summary>
                      <pre className="mt-2 max-h-52 overflow-auto whitespace-pre-wrap break-all rounded-lg bg-background p-2 font-mono text-[11px]">
                        {selectedRun.errorStack}
                      </pre>
                    </details>
                  ) : null}
                </div>
              ) : null}

              <div>
                <div className="flex items-center justify-between gap-2">
                  <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground">Returned values</p>
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    onClick={() => void copyText(prettyResult(selectedRun.resultText), "Result")}
                  >
                    <Copy />
                    <span className="sr-only">Copy result</span>
                  </Button>
                </div>
                <pre className="mt-1 max-h-[45vh] overflow-auto rounded-xl border border-border bg-muted/30 p-3 font-mono text-[11px] leading-relaxed">
                  {prettyResult(selectedRun.resultText)}
                </pre>
                {selectedRun.resultTruncated ? (
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    The stored result was truncated. Check the deployment logs for the full body.
                  </p>
                ) : null}
              </div>

              <DialogFooter>
                <Button variant="outline" size="sm" onClick={() => setSelectedRun(null)}>
                  Close
                </Button>
              </DialogFooter>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </main>
  )
}
