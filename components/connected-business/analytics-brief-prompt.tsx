"use client"

import { CalendarClock, Download, Sparkles } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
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
  return (
    <button
      type="button"
      onClick={onOpen}
      className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background/60 px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:border-primary/40 hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      title={issueCount > 0 ? `${issueCount} issue${issueCount === 1 ? "" : "s"} found in this window` : "No issues found in this window"}
    >
      <Download className="size-3" aria-hidden />
      Download Fix Brief
      <span className="rounded-full bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-primary">
        {issueCount} issue{issueCount === 1 ? "" : "s"}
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

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? onOpenChange(true) : close())}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="size-4 text-primary" aria-hidden />
            {issueCount > 0
              ? `${issueCount} friction point${issueCount === 1 ? "" : "s"} worth fixing`
              : "Your analytics fix brief"}
          </DialogTitle>
          <DialogDescription>
            {siteLabel(context)} · {confidence.headline} · {confidence.label.toLowerCase()}
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-3">
          <p className="text-sm leading-6 text-muted-foreground">
            A brief written for your coding agent: the evidence, the page to open and the guardrails it must not
            break. Built from this window, no credits.
          </p>

          {confidence.caveats.length > 0 ? (
            <ul className="flex flex-col gap-1 rounded-lg border border-amber-500/25 bg-amber-500/5 p-3 text-xs leading-5 text-amber-700 dark:text-amber-300">
              {confidence.caveats.map((caveat) => (
                <li key={caveat}>{caveat}</li>
              ))}
            </ul>
          ) : null}

          {top.length > 0 ? (
            <ul className="flex flex-col gap-1.5 text-sm text-foreground">
              {top.map((issue) => (
                <li key={`${issue.kind}-${issue.path}-${issue.title}`} className="flex min-w-0 items-start gap-2">
                  <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-primary/70" aria-hidden />
                  <span className="min-w-0 break-words">{issue.title}</span>
                </li>
              ))}
              {issues.length > top.length ? (
                <li className="pl-3.5 text-xs text-muted-foreground">and {issues.length - top.length} more in the file</li>
              ) : null}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">No actionable friction was found in this window.</p>
          )}
        </div>

        <DialogFooter>
          <Button variant="ghost" size="sm" onClick={close}>
            <CalendarClock className="mr-2 size-3.5" aria-hidden />
            Remind me next week
          </Button>
          <Button size="sm" onClick={download}>
            <Download className="mr-2 size-3.5" aria-hidden />
            Download Fix Brief (.md)
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
