"use client"

import Link from "next/link"
import { ArrowRight, Bot, Eye, FileText, Radar, Sparkles, Wand2 } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { buttonVariants } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { useAgentReports } from "@/lib/client/agent-reports"
import { relativeTime } from "@/lib/client/format"
import type { AutonomousAgentKind } from "@/lib/types/autonomous-agents"
import { cn } from "@/lib/utils"

const KIND_ICON: Record<AutonomousAgentKind, typeof Bot> = {
  start: Sparkles,
  scout: Radar,
  optimize: Wand2,
  watch: Eye,
  brief: FileText,
}

function countLabel(count: number, singular: string): string {
  return `${count} ${singular}${count === 1 ? "" : "s"}`
}

/**
 * The dashboard's view of autonomous work. A locked plan or a switched-off
 * surface renders nothing; an account with no reports gets the way to start.
 */
export function AgentReportsCard() {
  const { data, error, isLoading } = useAgentReports()

  if (data && (data.planDenied || !data.enabled)) return null

  const reports = (data?.reports ?? []).slice(0, 3)

  return (
    <section className="rounded-2xl border border-border bg-card p-4 sm:p-5">
      <div className="flex items-center justify-between gap-3">
        <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-muted-foreground">
          Latest agent reports
        </p>
        <Link href="/agents" className="inline-flex items-center gap-1 text-xs text-primary hover:underline">
          All agents <ArrowRight className="size-3" aria-hidden />
        </Link>
      </div>

      {isLoading && !data ? (
        <div className="mt-3 space-y-2">
          <Skeleton className="h-16" />
          <Skeleton className="h-16" />
        </div>
      ) : error ? (
        <p className="mt-3 text-sm text-muted-foreground">Agent reports aren&apos;t available right now.</p>
      ) : reports.length === 0 ? (
        <div className="mt-3 flex flex-col items-start gap-3 rounded-xl border border-dashed border-border bg-background/40 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="text-sm font-medium">No agent has reported yet</p>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">
              An agent can read a business on a schedule and write what it found while you are away.
            </p>
          </div>
          <Link href="/agents" className={cn(buttonVariants({ size: "sm" }), "shrink-0")}>
            Set up an agent
          </Link>
        </div>
      ) : (
        <ul className="mt-3 space-y-2">
          {reports.map((report) => {
            const Icon = KIND_ICON[report.kind]
            return (
              <li key={report.runId}>
                <Link
                  href={`/agents/${report.agentId}?run=${report.runId}`}
                  className="flex gap-3 rounded-xl border border-border bg-background/40 p-3 transition-colors hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <Icon className="size-4" aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="truncate text-sm font-medium">{report.agentName}</span>
                      <span className="truncate text-[11px] text-muted-foreground">{report.projectName}</span>
                      <span className="ml-auto shrink-0 text-[11px] text-muted-foreground">
                        {relativeTime(report.completedAt)}
                      </span>
                    </span>
                    <span className="mt-1 line-clamp-2 block text-xs leading-5 text-muted-foreground">
                      {report.summary}
                    </span>
                    <span className="mt-1.5 flex flex-wrap items-center gap-2 text-[10px] text-muted-foreground">
                      <span>{countLabel(report.findings, "finding")}</span>
                      <span aria-hidden>·</span>
                      <span>{countLabel(report.actions, "next step")}</span>
                      {report.source === "schedule" ? (
                        <Badge variant="secondary" className="text-[10px]">
                          Scheduled
                        </Badge>
                      ) : null}
                    </span>
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
