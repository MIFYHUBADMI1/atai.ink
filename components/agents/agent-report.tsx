"use client"

import { AlertTriangle, CheckCircle2, Eye, Sparkles } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import type { AgentReport } from "@/lib/types/autonomous-agents"
import { formatTimestamp } from "@/lib/client/format"

const SEVERITY: Record<string, { label: string; className: string }> = {
  high: { label: "High", className: "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300" },
  medium: { label: "Medium", className: "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300" },
  low: { label: "Low", className: "border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-900 dark:bg-sky-950/40 dark:text-sky-300" },
}

const ACTION_KIND: Record<string, string> = {
  do: "Do now",
  review: "Review",
  ask: "Ask the co-founder",
}

export function AgentReportView({ report }: { report: AgentReport }) {
  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-border bg-muted/30 p-4">
        <p className="whitespace-pre-line text-sm leading-relaxed text-foreground">{report.summary}</p>
        <p className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
          <span>{formatTimestamp(report.generatedAt)}</span>
          {report.engine ? <span className="font-mono">{report.engine}</span> : null}
          {!report.parsed ? (
            <Badge variant="secondary" className="text-[10px]">Raw AI reply</Badge>
          ) : null}
        </p>
      </div>

      {report.findings.length > 0 ? (
        <div>
          <p className="mb-2 flex items-center gap-2 text-sm font-medium">
            <Eye className="size-4 text-primary" /> Findings
          </p>
          <div className="space-y-2">
            {report.findings.map((finding, index) => {
              const tone = SEVERITY[finding.severity] ?? SEVERITY.medium
              return (
                <div key={`${finding.title}-${index}`} className="rounded-xl border border-border bg-card p-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-sm font-medium">{finding.title}</p>
                    <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-medium ${tone.className}`}>
                      {tone.label}
                    </span>
                  </div>
                  <p className="mt-1.5 text-sm text-muted-foreground">{finding.detail}</p>
                  {finding.evidence ? (
                    <p className="mt-2 rounded-lg bg-muted/60 px-2.5 py-1.5 text-xs text-muted-foreground">
                      Evidence: {finding.evidence}
                    </p>
                  ) : null}
                </div>
              )
            })}
          </div>
        </div>
      ) : null}

      {report.actions.length > 0 ? (
        <div>
          <p className="mb-2 flex items-center gap-2 text-sm font-medium">
            <Sparkles className="size-4 text-primary" /> Next steps
          </p>
          <ol className="space-y-2">
            {report.actions.map((action, index) => (
              <li key={`${action.title}-${index}`} className="rounded-xl border border-border bg-card p-3.5">
                <div className="flex items-start gap-3">
                  <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[11px] font-semibold text-primary">
                    {index + 1}
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-medium">{action.title}</p>
                    <p className="mt-1 text-sm text-muted-foreground">{action.detail}</p>
                    <Badge variant="outline" className="mt-2 text-[10px]">{ACTION_KIND[action.kind] ?? "Review"}</Badge>
                  </div>
                </div>
              </li>
            ))}
          </ol>
        </div>
      ) : null}

      {report.parsed && report.findings.length === 0 && report.actions.length === 0 ? (
        <p className="flex items-center gap-2 rounded-xl border border-border bg-card p-3 text-sm text-muted-foreground">
          <CheckCircle2 className="size-4 text-emerald-600" /> The agent found nothing that needs attention in this read.
        </p>
      ) : null}

      {!report.parsed ? (
        <p className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          The engine answered, but not in the report format. The reply is shown exactly as it was written.
        </p>
      ) : null}
    </div>
  )
}
