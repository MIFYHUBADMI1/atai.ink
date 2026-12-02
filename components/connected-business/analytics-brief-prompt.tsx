"use client"

import { Download, Sparkles, X } from "lucide-react"
import { useEffect, useState } from "react"
import { toast } from "sonner"

import type { ProductFunnel, ProductRetention } from "@/lib/analytics/product/insights"
import type { ProductSummary } from "@/lib/analytics/product/summary"
import {
  analyticsFixBriefFilename,
  analyticsIssues,
  buildAnalyticsFixBrief,
  type AnalyticsBriefInput,
} from "@/lib/connected-business/analytics-fix-brief"
import {
  readAnalyticsBriefPrompt,
  recordAnalyticsBriefPrompt,
  shouldPromptAnalyticsBrief,
} from "@/lib/connected-business/analytics-brief-prompt"

/**
 * The prompt and the download button are the same laptop: the brief is built
 * in the browser from the window already on screen, so neither path calls a
 * model or spends a credit. Both write the seven-day quiet period.
 */
export interface AnalyticsBriefContext {
  /** The analytics endpoint path — one record per business. */
  scope: string
  businessName: string
  hostname: string | null
  summary: ProductSummary
  funnel: ProductFunnel
  retention: ProductRetention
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
  // Downloading starts the same quiet period as dismissing, so saving the
  // file does not bring the prompt straight back.
  recordAnalyticsBriefPrompt(context.scope, "downloaded")
}

/** Always-available download, for a founder who dismissed the prompt. */
export function AnalyticsBriefButton({ context }: { context: AnalyticsBriefContext }) {
  function download() {
    try {
      saveBrief(context)
      toast.success("Fix brief downloaded — hand it to your coding agent.")
    } catch {
      toast.error("The fix brief could not be created.")
    }
  }

  return (
    <button
      type="button"
      onClick={download}
      className="inline-flex items-center gap-1.5 rounded-full border border-border px-2.5 py-1 font-medium text-foreground transition-colors hover:bg-muted"
    >
      <Download className="size-3" aria-hidden />
      Fix brief
    </button>
  )
}

export function AnalyticsBriefPrompt({ context }: { context: AnalyticsBriefContext }) {
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    setVisible(
      shouldPromptAnalyticsBrief({
        summary: context.summary,
        funnel: context.funnel,
        retention: context.retention,
        lastPromptedAt: readAnalyticsBriefPrompt(context.scope),
      }),
    )
  }, [context.scope, context.summary, context.funnel, context.retention])

  if (!visible) return null
  const issueCount = analyticsIssues({
    summary: context.summary,
    funnel: context.funnel,
    retention: context.retention,
  }).length
  if (issueCount === 0) return null

  function dismiss() {
    recordAnalyticsBriefPrompt(context.scope, "dismissed")
    setVisible(false)
  }

  function download() {
    try {
      saveBrief(context)
      setVisible(false)
      toast.success("Fix brief downloaded — hand it to your coding agent.")
    } catch {
      toast.error("The fix brief could not be created.")
    }
  }

  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-primary/25 bg-primary/5 p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 items-start gap-3">
        <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary ring-1 ring-primary/15">
          <Sparkles className="size-4" aria-hidden />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-medium text-foreground">
            Your data shows {issueCount} friction point{issueCount === 1 ? "" : "s"} worth fixing
          </p>
          <p className="mt-1 max-w-xl text-xs leading-5 text-muted-foreground">
            Download a fix brief written for your coding agent — the evidence, the page to open and the guardrails it
            must not break. Built from this window, no credits.
          </p>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2 sm:self-center">
        <button
          type="button"
          onClick={download}
          className="inline-flex items-center gap-1.5 rounded-full bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground transition-opacity hover:opacity-90"
        >
          <Download className="size-3" aria-hidden />
          Download brief
        </button>
        <button
          type="button"
          onClick={dismiss}
          aria-label="Dismiss the fix brief prompt"
          className="inline-flex items-center gap-1.5 rounded-full border border-border px-2.5 py-1.5 text-xs text-muted-foreground transition-colors hover:text-foreground"
        >
          <X className="size-3" aria-hidden />
          Dismiss
        </button>
      </div>
    </div>
  )
}
