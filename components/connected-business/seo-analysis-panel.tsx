"use client"

import { useEffect, useMemo, useState } from "react"
import {
  ArrowRight,
  Check,
  ChevronDown,
  CircleAlert,
  Copy,
  ListChecks,
  ShieldAlert,
  TriangleAlert,
} from "lucide-react"
import { toast } from "sonner"

import { Chip } from "@/components/connected-business/page-ui"
import {
  buildSeoActionPlan,
  fixPromptForIssue,
  fixPromptForPlanStep,
  seoPlanStorageKey,
} from "@/lib/connected-business/seo-action-plan"
import { SeoSpecialistButton } from "@/components/connected-business/seo-specialist-panel"
import type { SeoSpecialistContext } from "@/lib/connected-business/seo-specialist-chat"
import type { SeoAnalysisReport, SeoAnalysisSeverity } from "@/lib/types/db"

const SEVERITY_TONE: Record<SeoAnalysisSeverity, "danger" | "warning" | "muted"> = {
  critical: "danger",
  high: "danger",
  medium: "warning",
  low: "muted",
}

function scoreColor(score: number | null): string {
  if (score === null) return "var(--border)"
  if (score < 50) return "#ef4444"
  if (score < 80) return "#f59e0b"
  return "#10b981"
}

function ScoreDial({ score }: { score: number | null }) {
  const clamped = score === null ? 0 : Math.max(0, Math.min(100, score))
  return (
    <div className="flex shrink-0 items-center gap-3 sm:flex-col sm:items-end">
      <div
        className="relative size-24 rounded-full p-[3px]"
        style={{
          background: `conic-gradient(${scoreColor(score)} ${clamped * 3.6}deg, color-mix(in oklab, var(--border) 72%, transparent) 0deg)`,
        }}
        role="img"
        aria-label={score === null ? "SEO score not available" : `SEO score ${score} out of 100`}
      >
        <div className="flex size-full flex-col items-center justify-center rounded-full bg-card">
          <span className="text-2xl font-semibold tabular-nums">{score ?? "—"}</span>
          <span className="font-mono text-[9px] uppercase tracking-[0.16em] text-muted-foreground">/ 100</span>
        </div>
      </div>
      <div className="text-left sm:text-right">
        <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">SEO score</p>
        <p className="mt-0.5 max-w-[11rem] text-[10px] leading-4 text-muted-foreground">
          Atai&apos;s on-page assessment, not a search ranking.
        </p>
      </div>
    </div>
  )
}

async function copyPrompt(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    toast.success("Fix prompt copied — paste it into your coding agent or co-founder.")
  } catch {
    toast.error("The prompt could not be copied. Select the text and copy it manually.")
  }
}

function ToggleButton({ open, onClick, label = "Expand" }: { open: boolean; onClick: () => void; label?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-expanded={open}
      className="inline-flex items-center gap-1 rounded-full border border-border/80 px-2.5 py-1 text-[10px] font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <ChevronDown className={`size-3 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
      {open ? "Hide details" : label}
    </button>
  )
}

function PromptButton({ text, label = "Fix prompt" }: { text: string; label?: string }) {
  return (
    <button
      type="button"
      onClick={() => void copyPrompt(text)}
      className="inline-flex items-center gap-1 rounded-full border border-border/80 px-2.5 py-1 text-[10px] font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <Copy className="size-3" aria-hidden />
      {label}
    </button>
  )
}

function AskSpecialistButton({ context }: { context: SeoSpecialistContext }) {
  return <SeoSpecialistButton context={context} />
}

/**
 * The strict assessment the founder lands on in Understand. It exists to name
 * problems, risks and the next action — never to reassure with a perfect score.
 * The report is a plan: each issue and step can be expanded or turned into a
 * copy-ready fix prompt, and plan progress is kept per business.
 */
export function SeoAnalysisPanel({
  analysis,
  score,
  pagesCrawled,
  failedChecks,
  businessId,
}: {
  analysis: SeoAnalysisReport
  score: number | null
  pagesCrawled: number
  failedChecks?: number | null
  /** Used only to keep local plan progress separate per business. */
  businessId?: string
}) {
  const plan = useMemo(() => buildSeoActionPlan(analysis), [analysis])
  const storageKey = businessId ? seoPlanStorageKey(businessId, plan) : null
  const [done, setDone] = useState<Set<string>>(new Set())
  const [hydrated, setHydrated] = useState(false)
  const [openIssue, setOpenIssue] = useState<Set<number>>(new Set())
  const [openStep, setOpenStep] = useState<string | null>(plan[0]?.id ?? null)

  useEffect(() => {
    if (!storageKey) {
      setHydrated(true)
      return
    }
    try {
      const raw = window.localStorage.getItem(storageKey)
      if (raw) {
        const parsed: unknown = JSON.parse(raw)
        if (Array.isArray(parsed)) setDone(new Set(parsed.filter((id): id is string => typeof id === "string")))
      }
    } catch {
      // A blocked or corrupt local store starts an empty plan, not a broken page.
    }
    setHydrated(true)
  }, [storageKey])

  useEffect(() => {
    if (!hydrated || !storageKey) return
    try {
      window.localStorage.setItem(storageKey, JSON.stringify([...done]))
    } catch {
      // Progress is a convenience; the plan still works without persistence.
    }
  }, [done, hydrated, storageKey])

  const completed = plan.filter((step) => done.has(step.id)).length
  const nextStep = plan.find((step) => !done.has(step.id))
  const progress = plan.length > 0 ? Math.round((completed / plan.length) * 100) : 0

  function toggleDone(id: string) {
    setDone((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function toggleIssue(index: number) {
    setOpenIssue((current) => {
      const next = new Set(current)
      if (next.has(index)) next.delete(index)
      else next.add(index)
      return next
    })
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">Strict SEO assessment</p>
          <h3 className="mt-1 text-lg font-semibold tracking-tight">{analysis.headline}</h3>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">{analysis.verdict}</p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Chip tone={pagesCrawled < 5 ? "danger" : "muted"}>
              {pagesCrawled} page{pagesCrawled === 1 ? "" : "s"} crawled
            </Chip>
            {typeof failedChecks === "number" ? (
              <Chip tone={failedChecks > 0 ? "warning" : "muted"}>
                {failedChecks} failing check{failedChecks === 1 ? "" : "s"}
              </Chip>
            ) : null}
            <Chip tone="muted">Not a ranking report</Chip>
          </div>
        </div>
        <ScoreDial score={score} />
      </div>

      <p className="rounded-xl border border-border/70 bg-muted/20 p-3 text-xs leading-5 text-muted-foreground">
        {analysis.scoreExplanation}
      </p>

      <section className="rounded-xl border border-red-500/30 bg-red-500/5 p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <TriangleAlert className="size-4 shrink-0 text-red-600 dark:text-red-400" aria-hidden />
            <h4 className="text-sm font-semibold">Most critical finding</h4>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <PromptButton text={fixPromptForIssue({ ...analysis.mostCriticalFinding, severity: "critical" }, analysis)} />
            <AskSpecialistButton
              context={{
                id: "critical-finding",
                kind: "finding",
                title: analysis.mostCriticalFinding.title,
                severity: "critical",
                evidence: analysis.mostCriticalFinding.evidence,
                action: analysis.mostCriticalFinding.action,
                detail: analysis.mostCriticalFinding.whyItMatters,
              }}
            />
          </div>
        </div>
        <p className="mt-2 text-sm font-medium">{analysis.mostCriticalFinding.title}</p>
        <p className="mt-1 text-sm leading-6 text-muted-foreground">{analysis.mostCriticalFinding.whyItMatters}</p>
        <p className="mt-2 text-xs leading-5 text-muted-foreground">
          <span className="font-medium text-foreground">Evidence: </span>
          {analysis.mostCriticalFinding.evidence}
        </p>
        <p className="mt-2 flex items-start gap-2 text-sm leading-6">
          <ArrowRight className="mt-1 size-3.5 shrink-0 text-primary" aria-hidden />
          <span>{analysis.mostCriticalFinding.action}</span>
        </p>
      </section>

      <section className="border-t border-border/70 pt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CircleAlert className="size-4 text-amber-600 dark:text-amber-400" aria-hidden />
            <h4 className="text-sm font-semibold">Issues found</h4>
          </div>
          <Chip tone="muted">{analysis.issues.length}</Chip>
        </div>
        <ul className="mt-3 flex flex-col gap-2">
          {analysis.issues.map((issue, index) => {
            const open = openIssue.has(index)
            return (
              <li key={`${issue.title}-${index}`} className="rounded-xl border border-border/70 p-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => toggleIssue(index)}
                    aria-expanded={open}
                    className="min-w-0 flex-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <p className="break-words text-sm font-medium">{issue.title}</p>
                    <p className="mt-1 line-clamp-2 text-xs leading-5 text-muted-foreground">{issue.action}</p>
                  </button>
                  <Chip tone={SEVERITY_TONE[issue.severity]}>{issue.severity}</Chip>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <ToggleButton open={open} onClick={() => toggleIssue(index)} />
                  <PromptButton text={fixPromptForIssue(issue, analysis)} />
                  <AskSpecialistButton
                    context={{
                      id: `issue-${index}`,
                      kind: "issue",
                      title: issue.title,
                      severity: issue.severity,
                      evidence: issue.evidence,
                      action: issue.action,
                      detail: issue.whyItMatters,
                    }}
                  />
                </div>
                {open ? (
                  <div className="mt-3 space-y-2 border-t border-border/60 pt-3">
                    <p className="text-xs leading-5 text-muted-foreground">
                      <span className="font-medium text-foreground">Evidence: </span>
                      {issue.evidence}
                    </p>
                    <p className="text-sm leading-6 text-muted-foreground">{issue.whyItMatters}</p>
                    <p className="flex items-start gap-2 text-sm leading-6">
                      <ArrowRight className="mt-1 size-3.5 shrink-0 text-primary" aria-hidden />
                      <span>{issue.action}</span>
                    </p>
                    {issue.pages?.length ? (
                      <p className="break-all font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                        {issue.pages.join(" · ")}
                      </p>
                    ) : null}
                  </div>
                ) : null}
              </li>
            )
          })}
        </ul>
      </section>

      {analysis.risks.length ? (
        <details className="group border-t border-border/70 pt-4">
          <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <ShieldAlert className="size-4 text-amber-600 dark:text-amber-400" aria-hidden />
            Risks if nothing changes
            <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-normal text-muted-foreground">
              {analysis.risks.length}
            </span>
            <ChevronDown className="ml-auto size-3.5 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden />
          </summary>
          <ul className="mt-2 flex list-disc flex-col gap-1 pl-5 text-sm leading-6 text-muted-foreground">
            {analysis.risks.map((risk) => (
              <li key={risk}>{risk}</li>
            ))}
          </ul>
        </details>
      ) : null}

      {plan.length ? (
        <section className="rounded-2xl border border-primary/25 bg-primary/[0.04] p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <ListChecks className="size-4 text-primary" aria-hidden />
                <h4 className="text-sm font-semibold">What to do next</h4>
              </div>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">
                Work through one step at a time. Each step can be expanded or turned into a fix prompt.
              </p>
            </div>
            <div className="text-right">
              <p className="text-sm font-semibold tabular-nums">
                {completed} of {plan.length}
              </p>
              <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground">steps done</p>
            </div>
          </div>

          <div
            className="mt-3 h-1.5 overflow-hidden rounded-full bg-border/60"
            role="progressbar"
            aria-valuenow={progress}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${progress}%` }} />
          </div>

          <ol className="mt-4 flex flex-col gap-2">
            {plan.map((step, index) => {
              const isDone = done.has(step.id)
              const isNext = nextStep?.id === step.id
              const open = openStep === step.id
              return (
                <li
                  key={step.id}
                  className={`rounded-xl border p-3 transition-colors ${
                    isDone
                      ? "border-emerald-500/30 bg-emerald-500/5"
                      : isNext
                        ? "border-primary/40 bg-card"
                        : "border-border/70 bg-card/60"
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <button
                      type="button"
                      onClick={() => toggleDone(step.id)}
                      aria-label={isDone ? `Mark step ${index + 1} not done` : `Mark step ${index + 1} done`}
                      aria-pressed={isDone}
                      className={`mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                        isDone
                          ? "border-emerald-500/60 bg-emerald-500 text-white"
                          : "border-border bg-background text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {isDone ? <Check className="size-3.5" aria-hidden /> : index + 1}
                    </button>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setOpenStep(open ? null : step.id)}
                          aria-expanded={open}
                          className="min-w-0 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          {step.source !== "next_step" ? (
                            <p className={`break-words text-sm font-medium ${isDone ? "line-through text-muted-foreground" : ""}`}>
                              {step.title}
                            </p>
                          ) : null}
                          <p
                            className={`${step.source !== "next_step" ? "mt-1 " : ""}break-words text-sm leading-6 text-muted-foreground ${
                              isDone ? "line-through" : ""
                            }`}
                          >
                            {step.action}
                          </p>
                        </button>
                        {isDone ? (
                          <Chip tone="success">Done</Chip>
                        ) : isNext ? (
                          <Chip tone="primary">Next</Chip>
                        ) : step.source === "focus" ? (
                          <Chip tone="muted">Focus area</Chip>
                        ) : null}
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        <ToggleButton open={open} onClick={() => setOpenStep(open ? null : step.id)} />
                        <PromptButton text={fixPromptForPlanStep(step, analysis)} />
                        <AskSpecialistButton
                          context={{
                            id: `step-${step.id}`,
                            kind: "opportunity",
                            title: step.title,
                            status: step.source,
                            evidence: step.evidence ?? fixPromptForPlanStep(step, analysis).slice(0, 400),
                            action: step.action,
                            detail: step.why,
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => toggleDone(step.id)}
                          className="inline-flex items-center gap-1 rounded-full border border-border/80 px-2.5 py-1 text-[10px] font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <Check className="size-3" aria-hidden />
                          {isDone ? "Mark not done" : "Mark done"}
                        </button>
                      </div>
                      {open ? (
                        <div className="mt-3 space-y-2 border-t border-border/60 pt-3">
                          <p className="text-xs leading-5 text-muted-foreground">{step.why}</p>
                          {step.evidence ? (
                            <p className="text-xs leading-5 text-muted-foreground">
                              <span className="font-medium text-foreground">Evidence: </span>
                              {step.evidence}
                            </p>
                          ) : null}
                          {step.pages?.length ? (
                            <p className="break-all font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                              {step.pages.join(" · ")}
                            </p>
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                  </div>
                </li>
              )
            })}
          </ol>

          {completed === plan.length ? (
            <p className="mt-3 rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3 text-xs leading-5 text-emerald-700 dark:text-emerald-400">
              All steps are marked done. Re-run the crawl to verify the fixes. Progress is saved in this browser.
            </p>
          ) : null}
        </section>
      ) : null}
    </div>
  )
}
