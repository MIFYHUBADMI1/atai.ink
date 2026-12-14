"use client"

import { useMemo, useState } from "react"
import useSWR from "swr"
import { AlertTriangle, Bot, Clock, CreditCard, Loader2, RefreshCw } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { jsonFetcher } from "@/lib/client/api"
import { formatNumber, relativeTime } from "@/lib/client/format"
import type { AgentAdminOverview } from "@/lib/agents/admin"

function metric(value: number | null | undefined, unit = ""): string {
  if (value === null || value === undefined) return "—"
  return `${formatNumber(value)}${unit}`
}

export default function AdminAgentsPage() {
  const [userId, setUserId] = useState("")
  const [projectId, setProjectId] = useState("")
  const [applied, setApplied] = useState({ userId: "", projectId: "" })

  const url = useMemo(() => {
    const params = new URLSearchParams()
    if (applied.userId) params.set("userId", applied.userId)
    if (applied.projectId) params.set("projectId", applied.projectId)
    const query = params.toString()
    return `/api/admin/agents/overview${query ? `?${query}` : ""}`
  }, [applied])

  const { data, error, isLoading, mutate } = useSWR<AgentAdminOverview>(url, jsonFetcher, {
    refreshInterval: 30_000,
  })

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-muted-foreground">Operate</p>
          <h2 className="mt-1 text-2xl font-semibold tracking-tight">Autonomous agents</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Fleet health, execution throughput and credit consumption. Reports and prompts are never shown here.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => void mutate()} disabled={isLoading}>
          {isLoading ? <Loader2 className="mr-1.5 size-3.5 animate-spin" /> : <RefreshCw className="mr-1.5 size-3.5" />}
          Refresh
        </Button>
      </header>

      {data?.alerts?.length ? (
        <div className="mt-6 flex flex-col gap-2">
          {data.alerts.map((alert) => (
            <div
              key={alert.code}
              className={`flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-sm ${
                alert.level === "warning"
                  ? "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                  : "border-border bg-muted/30 text-muted-foreground"
              }`}
            >
              <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
              <span className="min-w-0 break-words">{alert.message}</span>
            </div>
          ))}
        </div>
      ) : null}

      <form
        className="mt-6 flex flex-wrap items-end gap-2"
        onSubmit={(event) => {
          event.preventDefault()
          setApplied({ userId: userId.trim(), projectId: projectId.trim() })
        }}
      >
        <label className="text-xs">
          User ID
          <input
            value={userId}
            onChange={(event) => setUserId(event.target.value)}
            placeholder="user_…"
            className="mt-1 block w-56 rounded-lg border border-border bg-background px-2.5 py-1.5 font-mono text-xs"
          />
        </label>
        <label className="text-xs">
          Project ID
          <input
            value={projectId}
            onChange={(event) => setProjectId(event.target.value)}
            placeholder="proj_…"
            className="mt-1 block w-56 rounded-lg border border-border bg-background px-2.5 py-1.5 font-mono text-xs"
          />
        </label>
        <Button size="sm" type="submit">
          Apply
        </Button>
        {applied.userId || applied.projectId ? (
          <Button
            size="sm"
            type="button"
            variant="ghost"
            onClick={() => {
              setUserId("")
              setProjectId("")
              setApplied({ userId: "", projectId: "" })
            }}
          >
            Clear
          </Button>
        ) : null}
      </form>

      {error ? (
        <Card className="mt-6 border-destructive/40">
          <CardContent className="flex items-center gap-2 py-6 text-sm text-destructive">
            <AlertTriangle className="size-4" />
            {error instanceof Error ? error.message : "Could not read agent telemetry."}
          </CardContent>
        </Card>
      ) : null}

      {data ? (
        <>
          <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-sm">
                  <Bot className="size-4 text-muted-foreground" /> Agents
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-semibold">{metric(data.agents.total)}</p>
                <p className="text-xs text-muted-foreground">
                  {metric(data.agents.active)} active · {metric(data.agents.paused)} paused
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-sm">
                  <Clock className="size-4 text-muted-foreground" /> Runs
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-semibold">{metric(data.runs.total)}</p>
                <p className="text-xs text-muted-foreground">
                  {metric(data.runs.queued)} queued · {metric(data.runs.running)} running · {metric(data.runs.failed)} failed
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-sm">
                  <CreditCard className="size-4 text-muted-foreground" /> Credits
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-semibold">{metric(data.credits.consumedLast24h)}</p>
                <p className="text-xs text-muted-foreground">
                  last 24h · {metric(data.credits.consumedTotal)} all time
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-sm">
                  <RefreshCw className="size-4 text-muted-foreground" /> Scheduler
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm font-medium">
                  {data.scheduler.lastSweepAt ? `Last sweep ${relativeTime(data.scheduler.lastSweepAt)}` : "No sweep recorded"}
                </p>
                <p className="text-xs text-muted-foreground">
                  {data.scheduler.nextRunAt ? `Next run ${relativeTime(data.scheduler.nextRunAt)}` : "No scheduled run"}
                </p>
                {data.scheduler.lastSweepError ? (
                  <p className="mt-1 text-xs text-destructive">Last sweep failed: {data.scheduler.lastSweepError}</p>
                ) : null}
              </CardContent>
            </Card>
          </div>

          <Card className="mt-4">
            <CardHeader>
              <CardTitle className="text-sm">Execution detail</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <p className="text-xs text-muted-foreground">Completed</p>
                <p className="font-medium">{metric(data.runs.completed)}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Last 24h</p>
                <p className="font-medium">{metric(data.runs.last24h)}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Average duration</p>
                <p className="font-medium">
                  {data.runs.avgDurationMs === null ? "—" : `${Math.round(data.runs.avgDurationMs / 1000)}s`}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Retried runs</p>
                <p className="font-medium">{metric(data.runs.retries)}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Last sweep</p>
                <p className="font-medium">
                  {metric(data.scheduler.lastSweepEnqueued)} enqueued · {metric(data.scheduler.lastSweepProcessed)} processed
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Last sweep result</p>
                <p className="font-medium">
                  {metric(data.scheduler.lastSweepCompleted)} completed · {metric(data.scheduler.lastSweepFailed)} failed
                </p>
              </div>
            </CardContent>
          </Card>

          <Card className="mt-4">
            <CardHeader>
              <CardTitle className="text-sm">Recent errors</CardTitle>
            </CardHeader>
            <CardContent>
              {data.recentErrors.length === 0 ? (
                <p className="text-sm text-muted-foreground">No run has recorded an error.</p>
              ) : (
                <ul className="flex flex-col divide-y divide-border">
                  {data.recentErrors.map((row) => (
                    <li key={row.id} className="py-2 text-sm first:pt-0 last:pb-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="secondary" className="text-[10px]">
                          {row.kind}
                        </Badge>
                        <span className="font-mono text-[11px] text-muted-foreground">{row.projectId}</span>
                        <span className="text-[11px] text-muted-foreground">{relativeTime(row.at)}</span>
                      </div>
                      <p className="mt-1 break-words text-xs text-destructive">{row.error}</p>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card className="mt-4">
            <CardHeader>
              <CardTitle className="text-sm">Busiest tenants</CardTitle>
            </CardHeader>
            <CardContent>
              {data.tenants.length === 0 ? (
                <p className="text-sm text-muted-foreground">No runs in this scope.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[560px] text-left text-sm">
                    <thead className="text-xs text-muted-foreground">
                      <tr>
                        <th className="py-2 pr-3 font-medium">User</th>
                        <th className="py-2 pr-3 font-medium">Project</th>
                        <th className="py-2 pr-3 font-medium">Runs</th>
                        <th className="py-2 pr-3 font-medium">Failed</th>
                        <th className="py-2 pr-3 font-medium">Credits</th>
                        <th className="py-2 font-medium">Last run</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.tenants.map((row) => (
                        <tr key={`${row.userId}:${row.projectId}`} className="border-t border-border">
                          <td className="py-2 pr-3 font-mono text-[11px]">{row.userId}</td>
                          <td className="py-2 pr-3 font-mono text-[11px]">{row.projectId}</td>
                          <td className="py-2 pr-3">{metric(row.runs)}</td>
                          <td className="py-2 pr-3">{metric(row.failed)}</td>
                          <td className="py-2 pr-3">{metric(row.credits)}</td>
                          <td className="py-2 text-xs text-muted-foreground">{relativeTime(row.lastRunAt)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </>
      ) : null}
    </div>
  )
}
