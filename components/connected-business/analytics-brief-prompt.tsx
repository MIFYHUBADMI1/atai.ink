"use client"

import { CalendarClock, Copy, Download, Sparkles } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { confidenceView } from "@/lib/analytics/product/confidence"
import type { ProductFunnel, ProductRetention } from "@/lib/analytics/product/insights"
import type { ProductSummary } from "@/lib/analytics/product/summary"
import {
  analyticsFixBriefFilename,
  analyticsIssues,
  buildAnalyticsFixBrief,
  type AnalyticsBriefInput,
  type AnalyticsIssue,
  type AnalyticsIssueKind,
} from "@/lib/connected-business/analytics-fix-brief"
import { recordBriefDismissed, recordBriefDownloaded } from "@/lib/connected-business/analytics-brief-prompt"

/**
 * The weekly nudge and the always-available download are the same laptop: the
 * brief is built in the browser from the window already on screen, so neither
 * path calls a model or spends a credit. Download and "Remind me next week"
 * both write the seven-day record.
 */
export interface AnalyticsBriefContext {
  businessId: string
  businessName: string
  hostname: string | null
  summary: ProductSummary
  funnel: ProductFunnel
  retention: ProductRetention
}

function siteLabel(context: AnalyticsBriefContext): string {
  if (!context.hostname) return context.businessName
  try {
    return new URL(context.hostname).hostname
  } catch {
    return context.hostname
  }
}

function briefInput(context: AnalyticsBriefContext, generatedAt: number): AnalyticsBriefInput {
  return {
    businessName: context.businessName,
    hostname: context.hostname,
    windowDays: context.summary.windowDays,
    summary: context.summary,
    funnel: context.funnel,
    retention: context.retention,
    generatedAt,
  }
}

/**
 * One row per finding: badge, title on its own line, path under it, count on
 * the right. Every level carries `min-w-0` so a long path truncates instead of
 * forcing the dialog wider than the screen — a grid child that cannot shrink
 * is what pushed the counts and the footer button out of view.
 */
export function AnalyticsIssueList({ issues }: { issues: AnalyticsIssue[] }) {
  return (
    <>
      {issues.map((issue) => (
        <li
          key={`${issue.kind}-${issue.path}-${issue.title}`}
          className="flex min-w-0 items-start gap-2.5 rounded-lg border border-border/80 bg-background/40 px-3 py-2"
        >
          <span
            className={`mt-0.5 shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ring-1 ${briefBadgeClass(issue.kind)}`}
          >
            {issue.badge}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium" title={issue.title}>
              {issue.title}
            </p>
            <p className="truncate font-mono text-[11px] text-muted-foreground" title={issue.path}>
              {issue.path}
            </p>
          </div>
          <span className="shrink-0 rounded-md bg-muted px-1.5 py-0.5 text-xs font-semibold tabular-nums text-foreground">
            {issue.metric}
          </span>
        </li>
      ))}
    </>
  )
}

/** A pill colour per finding, so RAGE never looks like a scroll hint. */
const ISSUE_BADGE_CLASS: Record<AnalyticsIssueKind, string> = {
  rage_clicks: "bg-rose-500/12 text-rose-700 ring-rose-500/25 dark:text-rose-300",
  dead_clicks: "bg-amber-500/12 text-amber-700 ring-amber-500/25 dark:text-amber-300",
  high_exit: "bg-orange-500/12 text-orange-700 ring-orange-500/25 dark:text-orange-300",
  funnel_dropoff: "bg-sky-500/12 text-sky-700 ring-sky-500/25 dark:text-sky-300",
  form_dropoff: "bg-violet-500/12 text-violet-700 ring-violet-500/25 dark:text-violet-300",
  shallow_scroll: "bg-slate-500/12 text-slate-600 ring-slate-500/25 dark:text-slate-300",
  high_bounce: "bg-amber-500/12 text-amber-700 ring-amber-500/25 dark:text-amber-300",
  low_conversion: "bg-emerald-500/12 text-emerald-700 ring-emerald-500/25 dark:text-emerald-300",
  weak_retention: "bg-sky-500/12 text-sky-700 ring-sky-500/25 dark:text-sky-300",
}

export function briefBadgeClass(kind: AnalyticsIssueKind): string {
  return ISSUE_BADGE_CLASS[kind]
}

/** The one metadata line: site, window, sample and the confidence in it. */
export function briefModalSubtitle(input: {
  site: string
  windowDays: number
  sessions: number
  confidenceLabel: string
}): string {
  return `${input.site} · ${input.windowDays}d window · ${input.sessions} ${input.sessions === 1 ? "visit" : "visits"} (${input.confidenceLabel})`
}

function saveBrief(context: AnalyticsBriefContext): void {
  const generatedAt = Date.now()
  const brief = buildAnalyticsFixBrief(briefInput(context, generatedAt))
  const filename = analyticsFixBriefFilename(context.hostname, generatedAt)
  const blob = new Blob([brief], { type: "text/markdown;charset=utf-8" })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement("a")
  anchor.href = url
  anchor.download = filename
  anchor.rel = "noopener"
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(url)
  // Downloading starts the same quiet period as dismissing, so the modal does
  // not return on the next poll.
  recordBriefDownloaded(context.businessId)
}

/** Always available in the analytics header, with the live issue count. */
export function AnalyticsBriefHeaderButton({
  issueCount,
  onOpen,
}: {
  issueCount: number
  onOpen: () => void
}) {
  const label = issueCount > 0 ? `${issueCount} issue${issueCount === 1 ? "" : "s"} found in this window` : "No issues found in this window"
  return (
    <button
      type="button"
      onClick={onOpen}
      title={label}
      aria-label={`Download Fix Brief — ${label}`}
      className="group relative inline-flex h-8 items-center gap-1.5 overflow-hidden rounded-full border border-primary/25 bg-gradient-to-r from-primary/10 via-background to-emerald-500/10 px-3 text-xs font-semibold text-foreground shadow-sm transition-all duration-300 hover:-translate-y-px hover:border-primary/45 hover:shadow-[0_10px_26px_-12px] hover:shadow-primary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span
        aria-hidden
        className="brief-sheen pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-foreground/10 to-transparent"
      />
      <Sparkles className="brief-spark size-3.5 text-primary" aria-hidden />
      <span className="relative">Download Fix Brief</span>
      <span className="relative ml-0.5 rounded-full bg-primary px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-primary-foreground">
        {issueCount}
      </span>
    </button>
  )
}

export function AnalyticsBriefModal({
  context,
  issueCount,
  open,
  onOpenChange,
}: {
  context: AnalyticsBriefContext
  issueCount: number
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const confidence = confidenceView(context.summary)
  const issues = analyticsIssues({ summary: context.summary, funnel: context.funnel, retention: context.retention })
  const top = issues.slice(0, 3)

  function close() {
    // Closing the modal is "remind me next week": it starts the same seven-day
    // quiet period as the explicit button.
    recordBriefDismissed(context.businessId)
    onOpenChange(false)
  }

  function download() {
    try {
      saveBrief(context)
      onOpenChange(false)
      toast.success("Fix brief downloaded — hand it to your coding agent.")
    } catch {
      toast.error("The fix brief could not be created.")
    }
  }

  const subtitle = briefModalSubtitle({
    site: siteLabel(context),
    windowDays: context.summary.windowDays,
    sessions: context.summary.sessions,
    confidenceLabel: confidence.label,
  })
  const caveat = confidence.caveats.join(" ")
  const remaining = Math.max(0, issues.length - top.length)

  async function copy() {
    try {
      await navigator.clipboard.writeText(buildAnalyticsFixBrief(briefInput(context, Date.now())))
      toast.success("Fix brief copied — paste it into your agent.")
    } catch {
      toast.error("The brief could not be copied.")
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? onOpenChange(true) : close())}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-x-hidden overflow-y-auto duration-200 sm:max-w-xl [&>*]:min-w-0">
        <DialogHeader className="min-w-0">
          <DialogTitle className="flex min-w-0 items-center gap-2 text-base">
            <Sparkles className="size-4 shrink-0 text-primary" aria-hidden />
            <span className="min-w-0 truncate">
              {issueCount > 0
                ? `${issueCount} UX issue${issueCount === 1 ? "" : "s"} worth fixing`
                : "Your analytics fix brief"}
            </span>
          </DialogTitle>
          <DialogDescription className="min-w-0 truncate tabular-nums">{subtitle}</DialogDescription>
        </DialogHeader>

        <div className="flex min-w-0 flex-col gap-3">
          {caveat ? (
            <p className="min-w-0 break-words rounded-lg bg-muted/50 px-3 py-2 text-xs leading-5 text-muted-foreground">
              {caveat}
            </p>
          ) : null}

          {top.length > 0 ? (
            <div className="flex min-w-0 flex-col gap-2">
              <ul className="flex min-w-0 flex-col gap-2">
                <AnalyticsIssueList issues={top} />
              </ul>
              {remaining > 0 ? (
                <p className="text-xs text-muted-foreground">
                  + {remaining} more issue{remaining === 1 ? "" : "s"} included in the brief
                </p>
              ) : null}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">No actionable friction was found in this window.</p>
          )}

          <p className="min-w-0 break-words text-xs leading-5 text-muted-foreground">
            A brief written for your coding agent: the evidence, the page to open and the guardrails it must not
            break. Built from this window, no credits.
          </p>
        </div>

        <div className="flex min-w-0 flex-col-reverse gap-2 border-t border-border/70 pt-3 sm:flex-row sm:items-center sm:justify-between">
          <Button variant="ghost" size="sm" onClick={close} className="justify-center">
            <CalendarClock className="mr-2 size-3.5" aria-hidden />
            Remind me next week
          </Button>
          <div className="flex min-w-0 flex-wrap items-center justify-end gap-2">
            <Button variant="outline" size="sm" onClick={() => void copy()} aria-label="Copy fix brief" title="Copy fix brief">
              <Copy className="size-3.5" aria-hidden />
            </Button>
            <Button size="sm" onClick={download} className="min-w-0 flex-1 sm:flex-none">
              <Download className="mr-2 size-3.5" aria-hidden />
              Download Fix Brief (.md)
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
