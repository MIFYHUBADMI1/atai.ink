"use client"

import { useEffect, useState } from "react"
import { CheckCircle2, Circle, Loader2, Sparkles } from "lucide-react"
import type { IntakeStageStatus } from "@/lib/types/business-intake"
import { cn } from "@/lib/utils"

interface ReadProgressProps {
  website: {
    status: IntakeStageStatus
    url?: string
    analyzed: boolean
    pagesCrawled?: number
  }
  assessment: { status: IntakeStageStatus }
  /** The address being read, when the domain record knows it. */
  hostname?: string
}

/** A stage counts as done for progress purposes when it finished, gaps and all. */
function settled(status: IntakeStageStatus): boolean {
  return status === "completed" || status === "partially_completed" || status === "skipped"
}

/**
 * A coarse, honest fill. We cannot know the real percentage, so the bar moves in
 * stage-sized steps (the width transitions smoothly) and shimmers to show it is
 * still working between steps — never a spinner that looks frozen.
 */
function fillPercent(website: IntakeStageStatus, assessment: IntakeStageStatus): number {
  if (assessment === "completed" || assessment === "partially_completed") return 100
  if (assessment === "processing") return 82
  if (settled(website)) return 58
  if (website === "processing") return 30
  if (website === "failed") return 18
  return 8
}

function formatClock(seconds: number): string {
  const minutes = Math.floor(seconds / 60)
  const rest = seconds % 60
  return `${minutes}:${String(rest).padStart(2, "0")}`
}

function StageRow({
  label,
  status,
  workingWord,
}: {
  label: string
  status: IntakeStageStatus
  workingWord: string
}) {
  const done = settled(status)
  const working = status === "processing"
  const failed = status === "failed"
  return (
    <li className="cofounder-step-in flex items-center gap-2.5">
      <span className="flex size-5 shrink-0 items-center justify-center">
        {done ? (
          <CheckCircle2 className="size-4 text-success" />
        ) : working ? (
          <Loader2 className="size-4 animate-spin text-primary" />
        ) : (
          <Circle className={cn("size-4", failed ? "text-destructive/70" : "text-muted-foreground/40")} />
        )}
      </span>
      <span
        className={cn(
          "min-w-0 flex-1 truncate text-sm",
          done
            ? "text-foreground"
            : working
              ? "font-medium text-foreground"
              : failed
                ? "text-destructive"
                : "text-muted-foreground",
        )}
      >
        {label}
      </span>
      <span
        className={cn(
          "shrink-0 font-mono text-[10px] uppercase tracking-[0.14em]",
          done
            ? "text-success"
            : working
              ? "text-primary"
              : failed
                ? "text-destructive"
                : "text-muted-foreground/60",
        )}
      >
        {done ? "Done" : working ? workingWord : failed ? "Failed" : "Up next"}
      </span>
    </li>
  )
}

/**
 * The live "your read is being written" panel. Replaces a bare spinner with a
 * ticking clock, an advancing shimmering bar and an animated stage checklist so
 * a run that takes a minute reads as working — never as a dead page.
 */
export function ReadProgress({ website, assessment, hostname }: ReadProgressProps) {
  const [seconds, setSeconds] = useState(0)

  useEffect(() => {
    const start = Date.now()
    setSeconds(0)
    const id = setInterval(() => setSeconds(Math.floor((Date.now() - start) / 1000)), 1000)
    return () => clearInterval(id)
  }, [])

  const siteLabel =
    hostname ?? website.url?.replace(/^https?:\/\//, "").replace(/\/$/, "") ?? "your website"
  const writing = assessment.status === "processing"
  const reading = website.status === "processing"
  const subline = writing
    ? "Writing your first read from what it just read."
    : reading
      ? `Reading ${siteLabel} — the pages, the products and how you talk about them.`
      : "Getting started. Reading your site next."

  return (
    <div className="rounded-2xl border border-primary/20 bg-primary/[0.04] p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <span className="relative flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
          <span aria-hidden className="cofounder-ping absolute inset-0 rounded-full border border-primary/40" />
          <Sparkles className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <p className="text-sm font-semibold text-foreground">Your co-founder is on it</p>
            <span className="font-mono text-[11px] tabular-nums text-muted-foreground">{formatClock(seconds)}</span>
          </div>
          <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{subline}</p>
        </div>
      </div>

      <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-primary/10">
        <div
          className="cofounder-progress cofounder-progress-live h-full rounded-full bg-primary"
          style={{ width: `${fillPercent(website.status, assessment.status)}%` }}
        />
      </div>

      <ol className="mt-4 flex flex-col gap-2.5">
        <StageRow key={`site-${website.status}`} label={`Reading ${siteLabel}`} status={website.status} workingWord="Reading…" />
        <StageRow key={`read-${assessment.status}`} label="Writing your first read" status={assessment.status} workingWord="Writing…" />
      </ol>

      <p className="mt-4 flex items-start gap-1.5 border-t border-primary/10 pt-3 text-[11px] leading-relaxed text-muted-foreground">
        <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-success/80" />
        Usually under two minutes. You can leave this tab open — it updates itself, and nothing is lost if you step away.
      </p>
    </div>
  )
}
