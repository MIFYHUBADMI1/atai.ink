"use client"

import { useEffect, useMemo, useRef, useState, useTransition } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import ReactMarkdown from "react-markdown"
import remarkGfm from "remark-gfm"
import {
  ArrowRight,
  BarChart3,
  BookOpenCheck,
  CheckCircle2,
  ChevronDown,
  Circle,
  CircleAlert,
  FileText,
  Globe,
  Loader2,
  Lock,
  RefreshCw,
  ScanText,
  SearchCheck,
  Sparkles,
  Target,
  TriangleAlert,
} from "lucide-react"
import { toast } from "sonner"

import { Chip, SectionCard } from "@/components/connected-business/page-ui"
import { type SeoPanelState } from "@/components/marketing/seo-audit-panel"
import { SeoAnalysisPanel } from "@/components/connected-business/seo-analysis-panel"
import { SeoSpecialistButton } from "@/components/connected-business/seo-specialist-panel"
import {
  SEO_SPECIALIST_ACTION_EVENT,
  type SeoSpecialistAction,
  type SeoSpecialistPageEvent,
} from "@/lib/connected-business/seo-specialist-chat"
import { SeoBriefDownloadButton } from "@/components/connected-business/seo-brief-download"
import { SeoBudgetDialog, type SeoBudgetCost, type SeoBudgetMode } from "@/components/connected-business/seo-budget-dialog"
import { EngineTroublePanel } from "@/components/existing-business/engine-trouble-panel"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Button, buttonVariants } from "@/components/ui/button"
import { formatTimestamp } from "@/lib/client/format"
import { cn } from "@/lib/utils"
import {
  SEO_JOURNEY_TARGET_EVENT,
  parseSeoJourneySession,
  seoStageAccess,
  seoStepMeta,
  type SeoUnderstandView,
} from "@/lib/connected-business/seo-journey"
import type {
  SeoEvidenceSource,
  SeoJourneyStage,
  SeoJourneyStageId,
  SeoJourneyView,
  SeoOpportunity,
} from "@/lib/connected-business/seo-journey"
import type {
  AssessmentFailureReason,
  BusinessAssessment,
  IntakeEngineRef,
  IntakeWebsiteReading,
} from "@/lib/types/business-intake"
import type { SeoSuggestionDoc, SeoSuggestionScope, SeoSuggestionSummary } from "@/lib/types/seo-suggestion"

class SeoRequestError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly body: unknown,
  ) {
    super(message)
    this.name = "SeoRequestError"
  }
}

class SeoIntakeError extends Error {
  constructor(
    message: string,
    readonly reason?: AssessmentFailureReason,
    readonly engine?: IntakeEngineRef,
  ) {
    super(message)
    this.name = "SeoIntakeError"
  }
}

function RawSeoAnalysisPanel({
  raw,
  model,
  parseIssue,
}: {
  raw: string
  model: string | null
  parseIssue: string | null
}) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Chip tone="warning">Raw AI reply</Chip>
        {model ? <span className="font-mono text-[11px] text-muted-foreground">{model}</span> : null}
      </div>
      <p className="text-sm leading-6 text-muted-foreground">
        The AI answered, but the reply could not be parsed into the strict report format. It is shown exactly as
        received so the answer is not hidden.
      </p>
      {parseIssue ? <p className="text-xs leading-5 text-muted-foreground">{parseIssue}</p> : null}
      <pre className="max-h-[36rem] overflow-auto whitespace-pre-wrap break-words rounded-xl border border-border bg-background/70 p-4 text-xs leading-5 text-foreground">
        {raw}
      </pre>
    </div>
  )
}

const FOCUS_REQUESTS = [
  {
    id: "homepage_seo",
    label: "Improve homepage SEO",
    request: "Investigate the homepage and produce a detailed suggestion file for its search performance and conversion path.",
  },
  {
    id: "search_visibility",
    label: "Improve search visibility",
    request: "Investigate why the site may be hard to discover in search and produce a detailed suggestion file for search visibility.",
  },
  {
    id: "conversions",
    label: "Improve website conversions",
    request: "Investigate the website's conversion path and produce a detailed suggestion file for improving conversions.",
  },
  {
    id: "content",
    label: "Improve website content",
    request: "Investigate the website content and produce a detailed suggestion file for making the pages clearer and more useful.",
  },
  {
    id: "visitor_exits",
    label: "Investigate visitor exits",
    request: "Investigate the pages where visitors leave and produce a detailed suggestion file for reducing harmful exits.",
  },
  {
    id: "growth_strategy",
    label: "Develop an overall growth strategy",
    request: "Produce a detailed overall growth strategy grounded in the current website, search and analytics evidence.",
  },
] as const

const STATUS_LABEL: Record<SeoEvidenceSource["status"], string> = {
  waiting: "Waiting",
  running: "Running",
  completed: "Completed",
  partial: "Partial",
  failed: "Failed",
  unavailable: "Unavailable",
}

const STATUS_TONE: Record<SeoEvidenceSource["status"], "muted" | "primary" | "success" | "warning" | "danger"> = {
  waiting: "muted",
  running: "primary",
  completed: "success",
  partial: "warning",
  failed: "danger",
  unavailable: "muted",
}

const PRIORITY_TONE = { high: "danger", medium: "warning", low: "muted" } as const
const PRIORITY_LABEL = { high: "High", medium: "Medium", low: "Low" } as const
const OPPORTUNITY_CATEGORY_LABEL = {
  homepage_seo: "Homepage SEO",
  page_seo: "Page SEO",
  website_content: "Content",
  search_visibility: "Search visibility",
  conversion: "Conversion",
  visitor_experience: "Visitor experience",
  technical_website: "Technical",
  site_wide_growth: "Site-wide growth",
} as const

const SUGGESTION_STATUS_TONE = {
  queued: "muted",
  generating: "primary",
  completed: "success",
  failed: "danger",
} as const

const IMPLEMENTATION_LABEL = {
  proposed: "Proposed — not executed",
  awaiting_approval: "Awaiting approval",
  approved: "Approved",
  in_progress: "In progress",
  completed: "Completed",
  blocked: "Blocked",
} as const

function n(value: number): string {
  return value.toLocaleString("en-US")
}

function pct(rate: number): string {
  return `${Math.round(rate * 100)}%`
}

function JourneyStepper({
  stages,
  current,
  completed,
  counts,
  onSelect,
}: {
  stages: SeoJourneyStage[]
  current: SeoJourneyStageId
  completed: ReadonlySet<SeoJourneyStageId>
  counts: Partial<Record<SeoJourneyStageId, number>>
  onSelect: (id: SeoJourneyStageId) => void
}) {
  return (
    <nav
      aria-label="SEO and conversion journey"
      className="flex gap-2 overflow-x-auto pb-1 sm:grid sm:grid-cols-5 sm:overflow-visible"
    >
      {stages.map((stage) => {
        const meta = seoStepMeta(stage.id)
        const isActive = stage.id === current
        const isDone = completed.has(stage.id)
        const access = seoStageAccess({ stages, active: current, completed, id: stage.id })
        const locked = !access.selectable && !isActive
        const count = counts[stage.id]
        return (
          <button
            key={stage.id}
            type="button"
            onClick={() => onSelect(stage.id)}
            disabled={!stage.available || locked}
            aria-current={isActive ? "step" : undefined}
            aria-disabled={!access.selectable || undefined}
            title={!stage.available ? stage.blockedReason : locked ? access.reason : meta.hint}
            className={cn(
              "group flex min-w-[164px] flex-1 flex-col gap-1 rounded-2xl border p-3 text-left transition-colors sm:min-w-0",
              isActive
                ? "border-primary/50 bg-primary/10 text-foreground"
                : "border-border/80 bg-card text-muted-foreground hover:border-border hover:text-foreground",
              isDone && !isActive && "border-emerald-500/30 bg-emerald-500/5",
              (!stage.available || locked) && "cursor-not-allowed opacity-55 hover:border-border/80 hover:text-muted-foreground",
            )}
          >
            <span className="flex items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-[0.14em]">
              <span>{stage.number}</span>
              {isDone ? (
                <CheckCircle2 className="size-3.5 text-emerald-600 dark:text-emerald-400" aria-label="Completed" />
              ) : stage.available ? (
                <Circle className={cn("size-3.5", isActive ? "text-primary" : "text-muted-foreground/50")} />
              ) : (
                <Lock className="size-3.5" aria-label="Awaiting prerequisites" />
              )}
            </span>
            <span className="flex min-w-0 items-center gap-1.5">
              <span className="truncate text-sm font-semibold leading-5">{meta.label}</span>
              {typeof count === "number" && count > 0 ? (
                <span className="shrink-0 rounded-full bg-background/80 px-1.5 py-0.5 font-mono text-[10px] tabular-nums">
                  {count}
                </span>
              ) : null}
            </span>
            <span className="line-clamp-2 text-[11px] leading-4">{meta.hint}</span>
          </button>
        )
      })}
    </nav>
  )
}

function StageHeading({ stage, intro }: { stage: SeoJourneyStage; intro: string }) {
  return (
    <div className="flex flex-col gap-2">
      <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-primary">
        Stage {stage.number} · {stage.title}
      </p>
      <h2 className="max-w-3xl text-balance text-xl font-semibold tracking-tight sm:text-2xl">{intro}</h2>
      <p className="max-w-2xl text-sm leading-6 text-muted-foreground">{stage.description}</p>
    </div>
  )
}

function StageFooter({
  next,
  note,
  onContinue,
  actionLabel,
  onAction,
}: {
  next?: SeoJourneyStage
  note: string
  onContinue?: () => void
  actionLabel?: string
  onAction?: () => void
}) {
  return (
    <div className="flex flex-col gap-3 border-t border-border/70 pt-4 sm:flex-row sm:items-center sm:justify-between">
      <p className="max-w-xl text-xs leading-5 text-muted-foreground">{note}</p>
      {next ? (
        <Button
          type="button"
          onClick={onContinue}
          disabled={!next.available}
          title={next.blockedReason}
          className="w-full sm:w-auto"
        >
          Continue to {next.title}
          <ArrowRight />
        </Button>
      ) : actionLabel && onAction ? (
        <Button type="button" onClick={onAction} className="w-full sm:w-auto">
          {actionLabel}
          <ArrowRight />
        </Button>
      ) : null}
    </div>
  )
}

function StageEmpty({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: typeof SearchCheck
  title: string
  description: string
  action?: React.ReactNode
}) {
  return (
    <div className="flex flex-col items-start gap-4 rounded-2xl border border-dashed border-border bg-muted/20 p-5">
      <span className="grid size-10 place-items-center rounded-xl bg-primary/10 text-primary ring-1 ring-primary/15">
        <Icon className="size-5" />
      </span>
      <div className="flex flex-col gap-1">
        <h3 className="text-base font-semibold">{title}</h3>
        <p className="max-w-2xl text-sm leading-6 text-muted-foreground">{description}</p>
      </div>
      {action ? <div className="flex flex-wrap items-center gap-2">{action}</div> : null}
    </div>
  )
}

function EvidenceCard({ source }: { source: SeoEvidenceSource }) {
  const Icon =
    source.id === "website"
      ? ScanText
      : source.id === "technical"
        ? SearchCheck
        : source.id === "search"
          ? Globe
          : BarChart3
  return (
    <div className="flex min-w-0 flex-col gap-2 rounded-2xl border border-border/80 bg-background/50 p-4">
      <div className="flex items-start justify-between gap-3">
        <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
          <Icon className="size-4" />
        </span>
        <Chip tone={STATUS_TONE[source.status]}>{STATUS_LABEL[source.status]}</Chip>
      </div>
      <div className="min-w-0">
        <p className="text-sm font-semibold">{source.title}</p>
        <p className="mt-0.5 break-words text-xs font-medium text-foreground">{source.summary}</p>
        <p className="mt-1 text-xs leading-5 text-muted-foreground">{source.detail}</p>
        {source.observedAt ? (
          <p className="mt-1 text-[10px] text-muted-foreground">Observed {formatTimestamp(source.observedAt)}</p>
        ) : null}
      </div>
    </div>
  )
}

function SearchSample({ report }: { report: SeoJourneyView["diagnosis"] }) {
  const search = report.searchVisibility
  if (!search) {
    return (
      <p className="rounded-xl border border-border/70 bg-muted/20 p-3 text-xs leading-5 text-muted-foreground">
        No search sample was available for this run. That is not evidence that the site is missing from search.
      </p>
    )
  }
  return (
    <div className="rounded-xl border border-border/70 bg-muted/20 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">Live search sample</p>
        <Chip tone={search.status === "observed" ? "primary" : "muted"}>
          {search.status === "observed" ? `${search.results.length} page${search.results.length === 1 ? "" : "s"}` : "unavailable"}
        </Chip>
      </div>
      <p className="mt-1 text-xs leading-5 text-muted-foreground">{search.note}</p>
      {search.results.length > 0 ? (
        <ul className="mt-2 flex flex-col gap-1">
          {search.results.slice(0, 6).map((result) => (
            <li key={result.url} className="min-w-0 break-all text-xs">
              <span className="font-medium">{result.title}</span>
              <span className="text-muted-foreground"> · {result.url}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}

function PageDiagnosisCard({ page }: { page: SeoJourneyView["diagnosis"]["pages"][number] }) {
  return (
    <details className="group rounded-2xl border border-border/80 bg-background/40 p-3 transition-colors open:bg-background/70">
      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-2">
        <Chip tone={PRIORITY_TONE[page.priority]}>{PRIORITY_LABEL[page.priority]}</Chip>
        <span className="min-w-0 break-all font-mono text-[11px] text-muted-foreground">{page.path}</span>
        {page.title ? <span className="min-w-0 truncate text-xs text-muted-foreground">· {page.title}</span> : null}
        <Chip tone={page.search === "seen" ? "success" : page.search === "not_seen" ? "warning" : "muted"}>
          {page.search === "seen" ? "In sample" : page.search === "not_seen" ? "Not in sample" : "Search unknown"}
        </Chip>
        <SeoSpecialistButton
          context={{
            id: `page-${page.path}`,
            kind: "page",
            title: page.title ?? page.path,
            status: page.priority,
            path: page.path,
            evidence: page.observed.join(" · "),
            action: page.fix,
            detail: page.possibleExplanation,
          }}
        />
        <ChevronDown className="ml-auto size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
      </summary>
      <div className="mt-3 grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <MiniStat label="Views" value={n(page.views)} />
            <MiniStat label="Visitors" value={n(page.visitors)} />
            <MiniStat label="Exits" value={n(page.exits)} />
            <MiniStat label="Exit rate" value={pct(page.exitRate)} />
            <MiniStat label="Conversion" value={pct(page.conversionRate)} />
          </div>
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">Observed</p>
            <ul className="mt-1 flex list-disc flex-col gap-1 pl-4 text-xs leading-5">
              {page.observed.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </div>
        </div>
        <div className="flex flex-col gap-3">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">Possible explanation</p>
            <p className="mt-1 text-xs leading-5">{page.possibleExplanation}</p>
          </div>
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">What to investigate</p>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">{page.needsInvestigation}</p>
          </div>
        </div>
      </div>
    </details>
  )
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-border/60 bg-muted/20 px-2 py-1.5">
      <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-muted-foreground">{label}</p>
      <p className="text-sm font-semibold tabular-nums">{value}</p>
    </div>
  )
}

function BentoStatGroup({
  title,
  items,
  hint,
}: {
  title: string
  items: Array<{ label: string; value: string }>
  hint?: string
}) {
  return (
    <div className="flex min-w-0 flex-col rounded-2xl border border-border/80 bg-card p-3">
      <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">{title}</p>
      <dl className="mt-2 flex flex-col gap-1.5">
        {items.map((item) => (
          <div key={item.label} className="flex items-baseline justify-between gap-2">
            <dt className="truncate text-[11px] text-muted-foreground">{item.label}</dt>
            <dd className="shrink-0 text-sm font-semibold tabular-nums text-foreground">{item.value}</dd>
          </div>
        ))}
      </dl>
      {hint ? <p className="mt-2 text-[10px] leading-4 text-muted-foreground">{hint}</p> : null}
    </div>
  )
}

type DiagnosisPageFilter = "all" | "needs_work" | "not_in_search"

const DIAGNOSIS_PAGE_FILTERS: Array<{ id: DiagnosisPageFilter; label: string }> = [
  { id: "all", label: "All pages" },
  { id: "needs_work", label: "Needs work" },
  { id: "not_in_search", label: "Not in search" },
]

/**
 * Stage 03 as a bento dashboard: the bottleneck and score carry the verdict,
 * four thematic tiles hold the numbers, the search sample runs full width, and
 * each page is its own card behind a quick filter. Values are the same ones
 * the flat list showed — only the hierarchy changed.
 */
export function SeoDiagnosisPanel({ diagnosis }: { diagnosis: SeoJourneyView["diagnosis"] }) {
  const [pageFilter, setPageFilter] = useState<DiagnosisPageFilter>("all")
  const health = diagnosis.health
  const pages = diagnosis.pages
  const counts: Record<DiagnosisPageFilter, number> = {
    all: pages.length,
    needs_work: pages.filter((page) => page.priority !== "low").length,
    not_in_search: pages.filter((page) => page.search === "not_seen").length,
  }
  const visiblePages =
    pageFilter === "needs_work"
      ? pages.filter((page) => page.priority !== "low")
      : pageFilter === "not_in_search"
        ? pages.filter((page) => page.search === "not_seen")
        : pages

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <section className="relative flex flex-col overflow-hidden rounded-2xl border border-amber-500/30 bg-gradient-to-br from-amber-500/10 via-card to-card p-4 sm:col-span-2 xl:row-span-2">
        <div className="flex items-start gap-2">
          <TriangleAlert className="mt-0.5 size-4 shrink-0 text-amber-500" aria-hidden />
          <div className="min-w-0">
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">Biggest bottleneck</p>
            <p className="mt-1 text-base font-semibold leading-7 text-foreground">{diagnosis.biggestBottleneck}</p>
          </div>
        </div>

        {health ? (
          <div className="mt-4 flex flex-wrap items-end gap-4">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">SEO score</p>
              <p className="mt-0.5 text-3xl font-semibold leading-none tabular-nums">
                {health.score === null ? "—" : health.score}
                <span className="text-sm font-normal text-muted-foreground">/100</span>
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <Chip tone="success">{n(health.pass)} passed</Chip>
              <Chip tone={health.fail > 0 ? "warning" : "muted"}>{n(health.fail)} to improve</Chip>
              <Chip tone="muted">{n(health.notObserved)} not observed</Chip>
            </div>
          </div>
        ) : (
          <p className="mt-3 text-xs leading-5 text-muted-foreground">No checks have been scored for this window yet.</p>
        )}

        {health?.sampled ? (
          <p className="mt-3 rounded-xl border border-amber-500/30 bg-amber-500/5 p-2.5 text-[11px] leading-5 text-amber-700 dark:text-amber-300">
            The analytics read hit its event cap. These numbers are a sampled floor, not an exact total.
          </p>
        ) : null}

        <p className="mt-3 text-[11px] leading-5 text-muted-foreground">
          Observed findings and visitor numbers are kept apart from possible explanations. A technical issue is not proof of
          a conversion problem.
        </p>
      </section>

      {health ? (
        <>
          <BentoStatGroup
            title="Checks"
            items={[
              { label: "Passed", value: n(health.pass) },
              { label: "To improve", value: n(health.fail) },
              { label: "Not observed", value: n(health.notObserved) },
            ]}
          />
          <BentoStatGroup
            title="Crawl & traffic"
            items={[
              { label: "Pages crawled", value: n(health.pagesCrawled) },
              { label: "Sessions", value: n(health.sessions) },
              { label: "Page views", value: n(health.pageViews) },
            ]}
          />
          <BentoStatGroup
            title="Audience"
            items={[
              {
                label: "Visitors",
                value: health.sessions > 0 ? n(diagnosis.analytics?.visitors ?? 0) : "—",
              },
              { label: "Exits", value: health.sessions > 0 ? n(diagnosis.analytics?.exits ?? 0) : "—" },
              { label: "Exit rate", value: health.sessions > 0 ? pct(diagnosis.analytics?.exitRate ?? 0) : "—" },
            ]}
            hint={health.sessions > 0 ? undefined : "No sessions in this window, so exits cannot be measured."}
          />
          <BentoStatGroup
            title="Conversion"
            items={[
              { label: "Conversion", value: pct(health.conversionRate) },
              { label: "Window", value: `${health.windowDays}d` },
            ]}
            hint="Measured from recorded events, never estimated."
          />
        </>
      ) : null}

      <section className="min-w-0 rounded-2xl border border-border/80 bg-card p-3 sm:col-span-2 xl:col-span-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">Search sample</p>
          <p className="text-[10px] text-muted-foreground">A live sample of what search returns — not a rank.</p>
        </div>
        <div className="mt-2">
          <SearchSample report={diagnosis} />
        </div>
      </section>

      <section className="min-w-0 rounded-2xl border border-border/80 bg-card p-4 sm:col-span-2 xl:col-span-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-baseline gap-2">
            <h3 className="text-sm font-semibold">Page-by-page diagnosis</h3>
            <p className="text-xs text-muted-foreground">Ordered by impact, not by page name.</p>
          </div>
          {pages.length ? (
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter pages">
              {DIAGNOSIS_PAGE_FILTERS.map((filter) => {
                const pressed = pageFilter === filter.id
                return (
                  <button
                    key={filter.id}
                    type="button"
                    onClick={() => setPageFilter(filter.id)}
                    aria-pressed={pressed}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors",
                      pressed
                        ? "border-primary/50 bg-primary/10 text-foreground"
                        : "border-border/80 bg-background text-muted-foreground hover:border-border hover:text-foreground",
                    )}
                  >
                    {filter.label}
                    <span className="font-mono text-[10px] tabular-nums text-muted-foreground">{counts[filter.id]}</span>
                  </button>
                )
              })}
            </div>
          ) : null}
        </div>

        {pages.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">
            No page-level analytics or page-specific findings are available yet.
          </p>
        ) : visiblePages.length === 0 ? (
          <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            No page matches this filter.
            <button
              type="button"
              onClick={() => setPageFilter("all")}
              className="font-medium text-primary hover:underline"
            >
              Show all pages
            </button>
          </div>
        ) : (
          <div className="mt-3 grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
            {visiblePages.map((page) => (
              <PageDiagnosisCard key={page.path} page={page} />
            ))}
          </div>
        )}
      </section>

      {diagnosis.siteWideFindings.length ? (
        <section className="min-w-0 rounded-2xl border border-border/80 bg-card p-4 sm:col-span-2 xl:col-span-4">
          <h3 className="text-sm font-semibold">Site-wide findings</h3>
          <ul className="mt-2 grid gap-1.5 sm:grid-cols-2">
            {diagnosis.siteWideFindings.map((finding) => (
              <li key={finding.id} className="text-sm leading-6">
                <span className="font-medium">{finding.label}</span>
                {finding.observed ? <span className="text-muted-foreground"> — {finding.observed}</span> : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  )
}

function OpportunityCard({ opportunity, onRequest }: { opportunity: SeoOpportunity; onRequest: () => void }) {
  return (
    <details className="group rounded-2xl border border-border/80 bg-background/40 p-3 transition-colors open:bg-background/70">
      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-2">
        <Chip tone={PRIORITY_TONE[opportunity.priority]}>{PRIORITY_LABEL[opportunity.priority]}</Chip>
        <Chip tone="muted">{OPPORTUNITY_CATEGORY_LABEL[opportunity.category]}</Chip>
        <span className="text-sm font-medium">{opportunity.title}</span>
        <span className="text-[10px] text-muted-foreground">{opportunity.pages.join(", ") || "site-wide"}</span>
        <SeoSpecialistButton
          context={{
            id: `opportunity-${opportunity.id}`,
            kind: "opportunity",
            title: opportunity.title,
            status: opportunity.priority,
            path: opportunity.pagePath ?? opportunity.pages[0] ?? null,
            evidence: opportunity.evidence.join(" · "),
            action: opportunity.whatToImprove,
            detail: opportunity.whyItMatters,
          }}
        />
        <ChevronDown className="ml-auto size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
      </summary>
      <div className="mt-3 flex flex-col gap-3">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">What was discovered</p>
          <p className="mt-1 text-sm leading-6">{opportunity.discovered}</p>
        </div>
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">Evidence</p>
          <ul className="mt-1 flex list-disc flex-col gap-1 pl-4 text-xs leading-5 text-muted-foreground">
            {opportunity.evidence.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">Why it matters</p>
            <p className="mt-1 text-xs leading-5">{opportunity.whyItMatters}</p>
          </div>
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">What should improve</p>
            <p className="mt-1 text-xs leading-5">{opportunity.whatToImprove}</p>
          </div>
        </div>
        <div className="rounded-xl border border-border/70 bg-muted/20 p-3">
          <p className="text-xs leading-5">
            <span className="font-medium">Can Atai execute this?</span> No. {opportunity.executionNote}
          </p>
          {opportunity.requiredInput ? (
            <p className="mt-1 text-xs leading-5 text-muted-foreground">
              <span className="font-medium">Founder input:</span> {opportunity.requiredInput}
            </p>
          ) : null}
        </div>
        <Button type="button" variant="outline" size="sm" onClick={onRequest} className="w-full sm:w-auto">
          <Sparkles className="size-3.5" />
          Take this to Suggestions
        </Button>
      </div>
    </details>
  )
}

function SuggestionStatusChip({ suggestion }: { suggestion: SeoSuggestionSummary }) {
  return (
    <Chip tone={SUGGESTION_STATUS_TONE[suggestion.status]}>
      {suggestion.status === "generating" ? "Writing" : suggestion.status === "queued" ? "Queued" : suggestion.status === "completed" ? "Ready" : "Failed"}
    </Chip>
  )
}

function SuggestionDetail({
  businessId,
  detail,
  onRetry,
  retrying,
}: {
  businessId: string
  detail: SeoSuggestionDoc | null
  onRetry?: () => void
  retrying?: boolean
}) {
  if (!detail) {
    return <p className="text-sm text-muted-foreground">Select a suggestion file to read it.</p>
  }
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <SuggestionStatusChip suggestion={detail} />
        <Chip tone="muted">{IMPLEMENTATION_LABEL[detail.implementationStatus]}</Chip>
        <span className="text-[10px] text-muted-foreground">Created {formatTimestamp(detail.createdAt)}</span>
      </div>
      <div>
        <h3 className="break-words text-base font-semibold">{detail.title}</h3>
        <p className="mt-1 text-xs leading-5 text-muted-foreground">
          {detail.scope === "page" ? `Page ${detail.pagePath}` : detail.scope === "focus" ? detail.focus : detail.scope === "site" ? "Whole website" : "Custom request"}
        </p>
      </div>

      {detail.status === "failed" ? (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-3">
          <p className="flex items-start gap-2 text-sm leading-6">
            <TriangleAlert className="mt-0.5 size-4 shrink-0 text-amber-500" />
            <span>{detail.error ?? "The suggestion file could not be generated."}</span>
          </p>
          {onRetry ? (
            <Button type="button" size="sm" variant="outline" className="mt-2" onClick={onRetry} disabled={retrying}>
              Try again
            </Button>
          ) : null}
        </div>
      ) : detail.status !== "completed" ? (
        <p className="text-sm leading-6 text-muted-foreground">
          The co-founder is writing this suggestion file from the evidence snapshot below. This page will update when it finishes.
        </p>
      ) : (
        <div className="rounded-xl border border-border/70 bg-background/60 p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">Suggestion file</p>
            <Link
              href={`/api/businesses/${businessId}/seo-suggestions/${detail.id}?format=markdown`}
              className={buttonVariants({ variant: "outline", size: "xs" })}
            >
              <FileText className="size-3" />
              Download .md
            </Link>
          </div>
          <div className="space-y-3 text-sm leading-6 text-foreground [&_h1]:text-xl [&_h1]:font-semibold [&_h2]:text-base [&_h2]:font-semibold [&_h3]:text-sm [&_h3]:font-semibold [&_li]:ml-4 [&_li]:list-disc [&_ol]:ml-4 [&_ol]:list-decimal [&_pre]:overflow-x-auto [&_pre]:rounded-lg [&_pre]:bg-muted [&_pre]:p-3 [&_code]:break-words">
            <ReactMarkdown remarkPlugins={[remarkGfm]}>{detail.content ?? ""}</ReactMarkdown>
          </div>
        </div>
      )}

      <div className="rounded-xl border border-border/70 bg-muted/20 p-3">
        <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">Evidence used</p>
        <ul className="mt-2 flex flex-col gap-1.5">
          {detail.evidence.sources.map((source) => (
            <li key={`${source.type}-${source.label}`} className="flex flex-wrap items-center gap-2 text-xs">
              <Chip tone={source.completeness === "unavailable" ? "warning" : source.completeness === "complete" ? "success" : "muted"}>
                {source.completeness}
              </Chip>
              <span className="font-medium">{source.label}</span>
              {source.collectedAt ? <span className="text-muted-foreground">{formatTimestamp(source.collectedAt)}</span> : null}
              {source.note ? <span className="break-words text-muted-foreground">— {source.note}</span> : null}
            </li>
          ))}
        </ul>
        <p className="mt-2 text-[11px] leading-5 text-muted-foreground">
          This snapshot is kept with the file. A later crawl does not rewrite it. Generating a suggestion never changes the website.
        </p>
      </div>
    </div>
  )
}

export function SeoConversionJourney({
  businessId,
  journey,
  reading,
  assessment,
  auditPanel,
}: {
  businessId: string
  journey: SeoJourneyView
  reading: IntakeWebsiteReading | null
  assessment: BusinessAssessment | null
  auditPanel: SeoPanelState
}) {
  const [active, setActive] = useState<SeoJourneyStageId>(() =>
    journey.analysis || journey.analysisRaw ? "understand" : "discover",
  )
  const [completed, setCompleted] = useState<Set<SeoJourneyStageId>>(
    () => new Set<SeoJourneyStageId>(journey.analysis || journey.analysisRaw ? ["discover"] : []),
  )
  const [subview, setSubview] = useState<SeoUnderstandView>("understand")
  const [viewReady, setViewReady] = useState(false)
  const [suggestions, setSuggestions] = useState<SeoSuggestionSummary[]>([])
  const [suggestionsLoading, setSuggestionsLoading] = useState(true)
  const [suggestionsError, setSuggestionsError] = useState<string | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [detail, setDetail] = useState<SeoSuggestionDoc | null>(null)
  const [busyRequest, setBusyRequest] = useState<string | null>(null)
  const [customRequest, setCustomRequest] = useState("")
  const [draft, setDraft] = useState<{ scope: SeoSuggestionScope; pagePath?: string; focus?: string; request: string } | null>(null)
  const router = useRouter()
  const [deepRun, setDeepRun] = useState<{
    stage: "idle" | "reading" | "auditing" | "report" | "done" | "failed"
    failedAt?: "reading" | "auditing" | "report"
    message?: string
  }>({ stage: "idle" })
  const [deepBusy, setDeepBusy] = useState(false)
  const [reportBusy, setReportBusy] = useState(false)
  const [budgetMode, setBudgetMode] = useState<SeoBudgetMode | null>(null)
  const [budgetOverride, setBudgetOverride] = useState<{ required: number; available: number } | null>(null)
  const [engineIssue, setEngineIssue] = useState<{ reason?: AssessmentFailureReason; engine?: IntakeEngineRef } | null>(
    null,
  )
  const auditIntentRef = useRef<string | null>(null)
  const lastEvidenceRefresh = useRef(0)
  const refreshFloorTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [isRefreshPending, startRefresh] = useTransition()
  const [refreshFloor, setRefreshFloor] = useState(false)
  const refreshingEvidence = isRefreshPending || refreshFloor
  const revealAuditRef = useRef<() => void>(() => {})
  const completionHydrated = useRef(false)
  const viewHydrated = useRef(false)
  const completedKey = `atai:seo-journey:completed:${businessId}`
  const viewKey = `atai:seo-journey:view:${businessId}`

  const stageById = useMemo(() => new Map(journey.stages.map((stage) => [stage.id, stage])), [journey.stages])
  // One bar, five steps: Discover is its own stage; stages 02–05 are the
  // Understand subviews, so the current step is the stage or the subview.
  const current: SeoJourneyStageId = active === "discover" ? "discover" : subview
  const currentStage = stageById.get(current) ?? journey.stages[0]
  // The heading names the step the founder is on, so "Stage 03 · Diagnosis"
  // never appears under an AI Report body.
  const headingStage: SeoJourneyStage = { ...currentStage, title: seoStepMeta(current).label }
  const stepIntro: Record<SeoJourneyStageId, string> = {
    discover: "Let's take a fresh look at your business before making any recommendation.",
    understand: "Now that the evidence is in, this is what the business looks like today.",
    diagnose: "Here is what the evidence shows, and what may be holding the business back.",
    opportunities: "These are the improvements the current evidence can support.",
    suggestions: "Now let's turn the evidence into a practical plan from your co-founder.",
  }
  const nextStageFor = (id: SeoJourneyStageId): SeoJourneyStage | undefined => {
    const index = journey.stages.findIndex((stage) => stage.id === id)
    return index >= 0 ? journey.stages[index + 1] : undefined
  }
  const allCompleted = journey.stages.every((stage) => completed.has(stage.id))

  const siteName = journey.hostname ?? "your site"
  const understandAvailable = Boolean(journey.stages.find((stage) => stage.id === "understand")?.available)
  // Counts ride on the step itself: findings, pages, opportunities, files.
  const stepCounts: Partial<Record<SeoJourneyStageId, number>> = {
    ...(journey.evidence.summary.pagesCrawled ? { discover: journey.evidence.summary.pagesCrawled } : {}),
    ...(journey.analysis?.issues.length ? { understand: journey.analysis.issues.length } : {}),
    ...(journey.diagnosis.pages.length ? { diagnose: journey.diagnosis.pages.length } : {}),
    ...(journey.opportunities.length ? { opportunities: journey.opportunities.length } : {}),
    ...(suggestions.length ? { suggestions: suggestions.length } : {}),
  }

  const budgetRequired = budgetOverride?.required ?? auditPanel.cost
  const budgetAvailable = budgetOverride?.available ?? auditPanel.available
  const deepShortfall = Math.max(0, budgetRequired - budgetAvailable)
  const deepDisabled = !auditPanel.enabled || !auditPanel.ready || deepBusy
  const budgetCost: SeoBudgetCost = {
    steps: auditPanel.costBreakdown
      ? [
          { label: "Reading the live site", value: auditPanel.costBreakdown.readingCost },
          { label: "First assessment", value: auditPanel.costBreakdown.assessmentCost },
          ...(auditPanel.costBreakdown.engineCost > 0
            ? [{ label: "Your engine", value: auditPanel.costBreakdown.engineCost }]
            : []),
          { label: "Technical crawl", value: auditPanel.costBreakdown.crawlCost },
          { label: "AI report", value: auditPanel.costBreakdown.analysisCost },
        ]
      : [{ label: "SEO audit", value: auditPanel.cost }],
    total: budgetRequired,
    available: budgetAvailable,
    shortfall: deepShortfall,
  }
  const readingDone =
    deepRun.stage === "auditing" ||
    deepRun.stage === "report" ||
    deepRun.stage === "done" ||
    (deepRun.stage === "failed" && (deepRun.failedAt === "auditing" || deepRun.failedAt === "report"))
  const readingActive = deepRun.stage === "reading"
  const readingFailed = deepRun.stage === "failed" && deepRun.failedAt === "reading"
  const auditDone = deepRun.stage === "report" || deepRun.stage === "done" || (deepRun.stage === "failed" && deepRun.failedAt === "report")
  const auditActive = deepRun.stage === "auditing"
  const auditFailed = deepRun.stage === "failed" && deepRun.failedAt === "auditing"
  const reportDone = deepRun.stage === "done"
  const reportActive = deepRun.stage === "report"
  const reportFailed = deepRun.stage === "failed" && deepRun.failedAt === "report"
  const reportCost = auditPanel.costBreakdown?.analysisCost ?? 0

  useEffect(() => {
    if (deepRun.stage !== "done" || !understandAvailable) return
    setCompleted((previous) => new Set(previous).add("discover"))
    setActive("understand")
    setSubview("understand")
    requestAnimationFrame(() => document.getElementById("seo-journey")?.scrollIntoView({ block: "start" }))
  }, [deepRun.stage, understandAvailable])

  function refreshEvidence() {
    if (refreshFloorTimer.current) clearTimeout(refreshFloorTimer.current)
    lastEvidenceRefresh.current = Date.now()
    setRefreshFloor(true)
    startRefresh(() => router.refresh())
    // A server refresh can finish before React paints the pending state. Keep
    // the control visibly busy for a moment so the click is never silent.
    refreshFloorTimer.current = setTimeout(() => setRefreshFloor(false), 1_200)
  }

  // The evidence cards are server data: the reading, crawl, search sample and
  // analytics are snapshots with their own observed timestamps. Refresh them
  // when the founder returns to the tab or after a quiet interval, so a card
  // never keeps showing yesterday's numbers while another surface has newer
  // analytics.
  useEffect(() => {
    const refresh = () => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") return
      const now = Date.now()
      if (now - lastEvidenceRefresh.current < 30_000) return
      lastEvidenceRefresh.current = now
      router.refresh()
    }
    refresh()
    const timer = window.setInterval(refresh, 60_000)
    window.addEventListener("focus", refresh)
    document.addEventListener("visibilitychange", refresh)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener("focus", refresh)
      document.removeEventListener("visibilitychange", refresh)
      if (refreshFloorTimer.current) clearTimeout(refreshFloorTimer.current)
    }
  }, [router])

  async function requestData<T>(url: string, init?: RequestInit): Promise<T> {
    const response = await fetch(url, {
      credentials: "include",
      ...init,
      headers: { accept: "application/json", ...(init?.headers ?? {}) },
    })
    const body = (await response.json().catch(() => null)) as
      | { ok?: boolean; data?: T; error?: { message?: string; meta?: Record<string, unknown> } }
      | null
    if (!response.ok || body?.ok === false || !body?.data) {
      throw new SeoRequestError(body?.error?.message ?? `Request failed (${response.status})`, response.status, body)
    }
    return body.data
  }

  async function waitForIntake(
    baselineCapturedAt: number,
    baselineAssessmentAt: number,
    baselineAssessmentAttemptedAt: number,
  ): Promise<void> {
    const deadline = Date.now() + 240_000
    while (Date.now() < deadline) {
      const [view, latest] = await Promise.all([
        requestData<{
          website: { status: string; submitted: boolean; error?: { message?: string } }
          assessment: {
            status: string
            generatedAt?: number
            attemptedAt?: number
            engine?: IntakeEngineRef
            error?: { message?: string; reason?: AssessmentFailureReason }
          }
        }>(`/api/businesses/${businessId}/intake`),
        requestData<{ completedAt: number | null; reading: { capturedAt?: number } | null }>(
          `/api/businesses/${businessId}/intake/reading`,
        ),
      ])
      if (view.website.status === "failed") {
        throw new Error(view.website.error?.message ?? "The website reading failed. Try again in a moment.")
      }
      const assessmentAttemptedAt = view.assessment.attemptedAt ?? 0
      if (view.assessment.status === "failed" && assessmentAttemptedAt > baselineAssessmentAttemptedAt) {
        throw new SeoIntakeError(
          view.assessment.error?.message ?? "The business assessment failed. Try again in a moment.",
          view.assessment.error?.reason,
          view.assessment.engine,
        )
      }
      const capturedAt = Math.max(latest.reading?.capturedAt ?? 0, latest.completedAt ?? 0)
      const assessmentAt = view.assessment.generatedAt ?? 0
      const readingDone = capturedAt > baselineCapturedAt
      const assessmentDone =
        view.assessment.status === "completed" && (baselineAssessmentAt === 0 || assessmentAt > baselineAssessmentAt)
      if (readingDone && assessmentDone) return
      if (!view.website.submitted) throw new Error("This business has no website address to read.")
      await new Promise((resolve) => setTimeout(resolve, 2_500))
    }
    throw new Error("The site read and assessment did not finish in time. Try again in a moment.")
  }

  function isIntakeInProgress(error: unknown): boolean {
    return (
      error instanceof SeoRequestError &&
      error.status === 409 &&
      (error.body as { error?: { code?: string } } | null)?.error?.code === "INTAKE_IN_PROGRESS"
    )
  }

  function newAuditIntent(): string {
    return typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `seo_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`
  }

  async function runDeepAudit() {
    if (deepBusy) return
    if (deepShortfall > 0) {
      setBudgetMode("shortfall")
      return
    }
    setBudgetOverride(null)
    setDeepBusy(true)
    let phase: "reading" | "auditing" = "reading"
    setDeepRun({ stage: "reading", message: `Reading ${siteName} and refreshing the business assessment…` })
    try {
      try {
        const started = await requestData<{ started: boolean }>(`/api/businesses/${businessId}/intake`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ action: "reassess" }),
        })
        if (!started.started) toast.message("A read is already running — waiting for it to finish.")
      } catch (error) {
        // A run that has just written its failure can still hold the claim for a
        // moment while it records the event and releases. Joining that run is
        // better than telling the founder to wait and giving them no way to.
        if (!isIntakeInProgress(error)) throw error
        toast.message("A read is already running — waiting for it to finish.")
        setDeepRun({ stage: "reading", message: `A read of ${siteName} is already running. Waiting for it to finish…` })
      }
      await waitForIntake(
        reading?.capturedAt ?? 0,
        assessment?.generatedAt ?? 0,
        journey.understanding.assessmentAttemptedAt ?? 0,
      )
      router.refresh()

      phase = "auditing"
      setDeepRun({ stage: "auditing", message: `Crawling ${siteName} and checking on-page fundamentals…` })
      if (!auditIntentRef.current) auditIntentRef.current = newAuditIntent()
      const data = await requestData<{
        score: { pass: number; fail: number }
        availableAfter?: number | null
        reportRefund?: "refunded" | "failed" | "not_charged"
        analysisCost?: number
        analysis?: unknown | null
        analysisRaw?: string | null
      }>(`/api/businesses/${businessId}/seo-audit`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ requestId: auditIntentRef.current }),
      })
      auditIntentRef.current = null
      if (!data.analysis && !data.analysisRaw) {
        setDeepRun({
          stage: "failed",
          failedAt: "report",
          message: "The crawl finished and is saved. The AI report was not produced — retry only the report below.",
        })
        toast.success(`Crawl complete — ${data.score.pass} passed, ${data.score.fail} to improve.`)
      } else if (data.analysisRaw && !data.analysis) {
        setDeepRun({ stage: "done", message: "Crawl and AI reply finished. Opening the raw AI report…" })
        toast.success(`Deep audit complete — the AI reply is shown as received.`)
      } else {
        setDeepRun({ stage: "done", message: "Both steps finished. Opening the strict analysis…" })
        toast.success(`Deep audit complete — ${data.score.pass} passed, ${data.score.fail} to improve.`)
      }
      if (data.reportRefund === "refunded" && (data.analysisCost ?? 0) > 0) {
        toast.message(`The AI report was not produced, so ${data.analysisCost} credits were returned.`)
      }
      if (typeof data.availableAfter === "number" && data.availableAfter < auditPanel.cost) {
        setBudgetOverride({ required: auditPanel.cost, available: data.availableAfter })
        setBudgetMode("low_balance")
      }
      router.refresh()
    } catch (error) {
      if (error instanceof SeoRequestError && error.status === 402) {
        const meta = (error.body as { error?: { meta?: Record<string, unknown> } } | null)?.error?.meta
        setBudgetOverride({
          required: auditPanel.cost,
          available: Number(meta?.available ?? auditPanel.available),
        })
        setBudgetMode("shortfall")
        setDeepRun({ stage: "idle" })
        return
      }
      const message = error instanceof Error ? error.message : "The deep audit could not finish."
      const engineRejected =
        error instanceof SeoIntakeError &&
        (error.reason === "rejected" ||
          error.reason === "model_unavailable" ||
          /provider rejected|switching engines/i.test(error.message))
      if (engineRejected) {
        setEngineIssue({ ...(error.reason ? { reason: error.reason } : {}), ...(error.engine ? { engine: error.engine } : {}) })
      }
      setDeepRun({ stage: "failed", failedAt: phase, message })
      toast.error(message)
    } finally {
      setDeepBusy(false)
    }
  }

  async function retryReport() {
    if (reportBusy || !auditPanel.latest) return
    setReportBusy(true)
    setDeepRun({
      stage: "report",
      message: "Writing the AI report from the saved crawl. The website will not be crawled again.",
    })
    try {
      const data = await requestData<{
        analysis: unknown | null
        analysisRaw?: string | null
        analysisCost?: number
        availableAfter?: number | null
        recommendationsMeta?: { status?: string } | null
      }>(`/api/businesses/${businessId}/seo-audit`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          action: "report",
          auditId: auditPanel.latest.id,
          requestId: newAuditIntent(),
        }),
      })
      if (!data.analysis && !data.analysisRaw) {
        throw new Error(
          data.recommendationsMeta?.status === "no_findings"
            ? "This crawl has no failing checks, so there is no AI report to write."
            : "The AI report was still not produced. The saved crawl is intact, so you can retry only the report again.",
        )
      }
      if (data.analysisRaw && !data.analysis) {
        toast.message("The AI reply was saved and is shown exactly as received.")
        setDeepRun({ stage: "done", message: "Raw AI reply ready. The crawl was reused, not repeated." })
      } else {
        toast.success("AI report ready — the saved crawl was reused.")
        setDeepRun({ stage: "done", message: "AI report ready. The crawl was reused, not repeated." })
      }
      router.refresh()
    } catch (error) {
      const message = error instanceof Error ? error.message : "The AI report could not be written."
      setDeepRun({ stage: "failed", failedAt: "report", message })
      toast.error(message)
    } finally {
      setReportBusy(false)
    }
  }

  function addCompleted(id: SeoJourneyStageId) {
    setCompleted((previous) => new Set(previous).add(id))
  }

  function applyStep(id: SeoJourneyStageId) {
    if (id === "discover") {
      setActive("discover")
    } else {
      setActive("understand")
      setSubview(id)
    }
    requestAnimationFrame(() => document.getElementById("seo-journey")?.scrollIntoView({ block: "start" }))
  }

  const specialistActionRef = useRef<(action: SeoSpecialistAction | SeoSpecialistPageEvent) => void>(() => {})

  function goTo(id: SeoJourneyStageId): boolean {
    const access = seoStageAccess({ stages: journey.stages, active: current, completed, id })
    if (!access.selectable || id === current) return false
    if (access.completesActive) addCompleted(current)
    applyStep(id)
    return true
  }

  // The hero trigger always reaches the audit runner: it is the page's one
  // action, not a journey step, so the forward-only rule does not apply.
  function revealAudit() {
    setActive("discover")
    requestAnimationFrame(() => {
      document.getElementById("seo-audit")?.scrollIntoView({ block: "start" })
      document.getElementById("seo-audit-run")?.focus({ preventScroll: true })
    })
  }
  revealAuditRef.current = revealAudit

  function selectSuggestion(id: string) {
    setSelected(id)
    setDetail(null)
  }

  function completeAndGo(id: SeoJourneyStageId) {
    addCompleted(current)
    applyStep(id)
  }

  function completeStage() {
    addCompleted(current)
  }

  async function loadSuggestions() {
    try {
      const response = await fetch(`/api/businesses/${businessId}/seo-suggestions`, {
        headers: { accept: "application/json" },
      })
      const body = (await response.json().catch(() => null)) as
        | { data?: { suggestions?: SeoSuggestionSummary[] } }
        | null
      if (response.ok && body?.data?.suggestions) {
        const loaded = body.data.suggestions
        setSuggestions(loaded)
        setSuggestionsError(null)
        setSelected((current) => (current && loaded.some((suggestion) => suggestion.id === current) ? current : null))
      } else if (!response.ok) {
        setSuggestionsError("The suggestion files could not be loaded.")
      }
    } catch {
      setSuggestionsError("The suggestion files could not be loaded.")
    } finally {
      setSuggestionsLoading(false)
    }
  }

  useEffect(() => {
    void loadSuggestions()
    // Initial load only; later updates come from the polling effect.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [businessId])

  useEffect(() => {
    const openCrawl = () => {
      if (window.location.hash !== "#seo-audit") return
      revealAuditRef.current()
    }
    window.addEventListener("hashchange", openCrawl)
    return () => window.removeEventListener("hashchange", openCrawl)
  }, [])

  // The page hero's "Run / Re-run audit" is in a sibling client component;
  // this event is how it asks the journey to reveal the runner.
  useEffect(() => {
    const jump = (event: Event) => {
      const detail = (event as CustomEvent<{ stage?: SeoJourneyStageId }>).detail
      if (detail?.stage === "discover") revealAuditRef.current()
    }
    window.addEventListener(SEO_JOURNEY_TARGET_EVENT, jump)
    return () => window.removeEventListener(SEO_JOURNEY_TARGET_EVENT, jump)
  }, [])

  // The SEO Specialist acts through the page it is docked on: it never holds a
  // credential, it asks this component to move or to start a file.
  useEffect(() => {
    const run = (event: Event) => {
      const action = (event as CustomEvent<SeoSpecialistAction | SeoSpecialistPageEvent>).detail
      if (action) specialistActionRef.current(action)
    }
    window.addEventListener(SEO_SPECIALIST_ACTION_EVENT, run)
    return () => window.removeEventListener(SEO_SPECIALIST_ACTION_EVENT, run)
  }, [])

  useEffect(() => {
    if (completionHydrated.current) return
    completionHydrated.current = true
    if (typeof window === "undefined") return
    try {
      const raw = window.sessionStorage.getItem(completedKey)
      if (!raw) return
      const parsed: unknown = JSON.parse(raw)
      if (!Array.isArray(parsed)) return
      const known = new Set(journey.stages.map((stage) => stage.id))
      const restored = parsed.filter(
        (id): id is SeoJourneyStageId => typeof id === "string" && known.has(id as SeoJourneyStageId),
      )
      if (restored.length) setCompleted((previous) => new Set([...previous, ...restored]))
    } catch {
      // A blocked storage API must not stop the journey.
    }
    // Restore once; later updates are written by the effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (typeof window === "undefined") return
    try {
      window.sessionStorage.setItem(completedKey, JSON.stringify([...completed]))
    } catch {
      // A blocked storage API must not stop the journey.
    }
  }, [completedKey, completed])

  // The view is client state, so a reload used to drop the founder back on
  // Understand even when they were reading a suggestion file. Keep the active
  // view and the selected file for this business in the tab session.
  useEffect(() => {
    if (viewHydrated.current) return
    viewHydrated.current = true
    if (typeof window === "undefined") {
      setViewReady(true)
      return
    }
    try {
      const raw = window.sessionStorage.getItem(viewKey)
      if (!raw) return
      const restored = parseSeoJourneySession(JSON.parse(raw), {
        understand: understandAvailable,
        diagnose: journey.diagnosis.available,
        opportunities: journey.opportunities.length > 0,
        suggestions: Boolean(journey.stages.find((stage) => stage.id === "suggestions")?.available),
      })
      if (restored.active) setActive(restored.active)
      if (restored.subview) setSubview(restored.subview)
      if (restored.selectedSuggestionId !== undefined) setSelected(restored.selectedSuggestionId)
    } catch {
      // A blocked or corrupt session store starts at the default view.
    } finally {
      setViewReady(true)
    }
    // Restore once; later changes are written by the effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewKey])

  useEffect(() => {
    if (!viewReady || typeof window === "undefined") return
    try {
      window.sessionStorage.setItem(viewKey, JSON.stringify({ active, subview, selectedSuggestionId: selected }))
    } catch {
      // The journey still works without persistence.
    }
  }, [viewKey, active, subview, selected, viewReady])

  const selectedUpdatedAt = suggestions.find((suggestion) => suggestion.id === selected)?.updatedAt
  const hasPending = suggestions.some((suggestion) => suggestion.status === "queued" || suggestion.status === "generating")
  useEffect(() => {
    if (!hasPending) return
    const timer = setInterval(() => void loadSuggestions(), 3_000)
    return () => clearInterval(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasPending, businessId])

  useEffect(() => {
    if (!selected) {
      setDetail(null)
      return
    }
    let cancelled = false
    fetch(`/api/businesses/${businessId}/seo-suggestions/${selected}`, { headers: { accept: "application/json" } })
      .then(async (response) => {
        const body = (await response.json().catch(() => null)) as { data?: { suggestion?: SeoSuggestionDoc } } | null
        if (!cancelled && response.ok && body?.data?.suggestion) setDetail(body.data.suggestion)
      })
      .catch(() => {
        if (!cancelled) toast.error("The suggestion file could not be loaded.")
      })
    return () => {
      cancelled = true
    }
    // The summary's updatedAt changes while the file is being written.
  }, [selected, businessId, selectedUpdatedAt])

  async function requestSuggestion(input: {
    scope: SeoSuggestionScope
    pagePath?: string
    focus?: string
    request?: string
    key: string
  }) {
    setBusyRequest(input.key)
    try {
      const response = await fetch(`/api/businesses/${businessId}/seo-suggestions`, {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify({
          scope: input.scope,
          ...(input.pagePath ? { pagePath: input.pagePath } : {}),
          ...(input.focus ? { focus: input.focus } : {}),
          ...(input.request ? { request: input.request } : {}),
        }),
      })
      const body = (await response.json().catch(() => null)) as
        | { data?: { suggestion?: SeoSuggestionSummary; started?: boolean }; error?: { message?: string } }
        | null
      if (!response.ok || !body?.data?.suggestion) {
        toast.error(body?.error?.message ?? "The suggestion request could not start.")
        return
      }
      const suggestion = body.data.suggestion
      setSuggestions((previous) => [suggestion, ...previous.filter((item) => item.id !== suggestion.id)])
      selectSuggestion(suggestion.id)
      setDraft(null)
      toast.success(
        body.data.started
          ? "Your co-founder is writing the suggestion file. This page will update when it finishes."
          : "That request already has a suggestion file. Opening it now.",
      )
    } catch {
      toast.error("The suggestion request could not start.")
    } finally {
      setBusyRequest(null)
    }
  }

  // Latest handlers for the panel's actions: the listener is registered once,
  // so it reads these refs instead of closing over stale state.
  specialistActionRef.current = (action: SeoSpecialistAction | SeoSpecialistPageEvent) => {
    const reveal = () =>
      requestAnimationFrame(() => {
        document.getElementById("seo-journey")?.scrollIntoView({ behavior: "smooth", block: "start" })
      })
    if (action.type === "open_stage") {
      if (goTo(action.stage)) reveal()
      return
    }
    if (action.type === "run_audit") {
      // Only the founder's own confirmation dispatches this; the cost guard is
      // the same one the button uses.
      if (!auditPanel.enabled) {
        toast.error("SEO audits are switched off for this account.")
        return
      }
      if (!auditPanel.ready) {
        toast.error(auditPanel.notReadyMessage)
        return
      }
      if (deepShortfall > 0) {
        toast.error(`You need ${deepShortfall} more credits for this audit.`)
        return
      }
      if (deepBusy) {
        toast.message("An audit is already running — it will finish on its own.")
        return
      }
      void runDeepAudit()
      reveal()
      return
    }
    if (action.type === "create_suggestion") {
      void requestSuggestion({
        scope: action.scope,
        ...(action.pagePath ? { pagePath: action.pagePath } : {}),
        request: action.request,
        key: `specialist-${Date.now()}`,
      })
      goTo("suggestions")
      reveal()
    }
  }

  function beginOpportunity(opportunity: SeoOpportunity) {
    setDraft({
      scope: opportunity.scope,
      ...(opportunity.pagePath ? { pagePath: opportunity.pagePath } : {}),
      ...(opportunity.scope === "site" ? { focus: "overall website improvement" } : {}),
      request: `Produce a detailed suggestion file for: ${opportunity.title}. Use the current evidence package and explain what should change, why, and how success will be measured.`,
    })
    applyStep("suggestions")
  }

  return (
    <div id="seo-journey" className="flex scroll-mt-24 flex-col gap-5">
      <JourneyStepper
        stages={journey.stages}
        current={current}
        completed={completed}
        counts={stepCounts}
        onSelect={goTo}
      />

      <StageHeading stage={headingStage} intro={stepIntro[current]} />

      {active === "discover" ? (
        <div id="seo-audit" className="flex scroll-mt-24 flex-col gap-5">
          <SectionCard
            icon={ScanText}
            title="Fresh evidence, collected in order"
            description="Website reading, the technical crawl, the search sample and analytics are separate sources. One can fail without hiding what the others found."
            actions={
              <div className="flex max-w-full flex-col items-stretch gap-1.5 sm:items-end">
                <Button
                  id="seo-audit-run"
                  type="button"
                  size="sm"
                  onClick={() => void runDeepAudit()}
                  disabled={deepDisabled}
                  className="w-full sm:w-auto"
                  aria-label={`${auditPanel.latest ? "Re-run" : "Run"} deep SEO audit and reading of ${siteName}`}
                  title={
                    !auditPanel.enabled
                      ? "SEO audits are switched off."
                      : !auditPanel.ready
                        ? auditPanel.notReadyMessage
                        : deepShortfall > 0
                          ? `You need ${deepShortfall} more credits for this audit.`
                          : undefined
                  }
                >
                  {deepBusy ? (
                    <Loader2 className="mr-2 size-3.5 animate-spin" aria-hidden />
                  ) : (
                    <Sparkles className="mr-2 size-3.5" aria-hidden />
                  )}
                  {deepBusy
                    ? deepRun.stage === "auditing"
                      ? "Auditing…"
                      : "Reading site…"
                    : auditPanel.latest
                      ? "Re-run deep audit"
                      : "Run deep audit"}
                  {auditPanel.cost > 0 ? <span className="ml-1 opacity-80">· {auditPanel.cost} credits</span> : null}
                </Button>
                <span className="max-w-full truncate text-[11px] text-muted-foreground" title={siteName}>
                  Reading + audit · {siteName}
                </span>
                {auditPanel.latest && !journey.analysis && !journey.analysisRaw ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => void retryReport()}
                    disabled={reportBusy || !auditPanel.ready}
                    className="w-full sm:w-auto"
                    aria-label={`Retry only the AI report for ${siteName}`}
                  >
                    {reportBusy ? (
                      <Loader2 className="mr-2 size-3.5 animate-spin" aria-hidden />
                    ) : (
                      <RefreshCw className="mr-2 size-3.5" aria-hidden />
                    )}
                    Retry AI report only
                    {reportCost > 0 ? <span className="ml-1 opacity-80">· {reportCost} credits</span> : null}
                  </Button>
                ) : null}
                {auditPanel.latest && !journey.analysis && !journey.analysisRaw ? (
                  <span className="max-w-full text-[11px] text-muted-foreground">
                    Uses the saved crawl — no second crawl.
                  </span>
                ) : null}
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={refreshEvidence}
                  disabled={refreshingEvidence || deepBusy || reportBusy}
                  aria-busy={refreshingEvidence}
                  className="w-full sm:w-auto"
                  aria-label={`Refresh the latest evidence for ${siteName}`}
                >
                  {refreshingEvidence ? (
                    <Loader2 className="mr-2 size-3.5 animate-spin" aria-hidden />
                  ) : (
                    <RefreshCw className="mr-2 size-3.5" aria-hidden />
                  )}
                  {refreshingEvidence ? "Refreshing…" : "Refresh evidence"}
                </Button>
              </div>
            }
          >
            {!auditPanel.enabled ? (
              <p className="text-sm leading-6 text-muted-foreground">
                SEO audits are switched off.{" "}
                <Link href="/settings/features" className="font-medium text-primary hover:underline">
                  Turn them on in Settings
                </Link>
                .
              </p>
            ) : !auditPanel.ready ? (
              <p className="text-sm leading-6 text-muted-foreground">{auditPanel.notReadyMessage}</p>
            ) : deepShortfall > 0 ? (
              <p className="flex flex-wrap items-center gap-2 text-sm leading-6 text-muted-foreground">
                <TriangleAlert className="size-4 shrink-0 text-amber-500" aria-hidden />
                <span>
                  The full SEO process costs {auditPanel.cost} credits and your balance is {auditPanel.available}. You
                  need {deepShortfall} more.
                </span>
                <button
                  type="button"
                  onClick={() => setBudgetMode("shortfall")}
                  className="font-medium text-primary hover:underline"
                >
                  See the steps and top up →
                </button>
              </p>
            ) : null}

            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              {journey.evidence.sources.map((source) => (
                <EvidenceCard key={source.id} source={source} />
              ))}
            </div>
            <div className="mt-5 grid grid-cols-2 gap-2 border-t border-border/70 pt-4 sm:grid-cols-4">
              <MiniStat label="Pages read" value={n(journey.evidence.summary.pagesRead)} />
              <MiniStat label="Pages crawled" value={journey.evidence.summary.pagesCrawled === null ? "—" : n(journey.evidence.summary.pagesCrawled)} />
              <MiniStat label="Sessions" value={n(journey.evidence.summary.analyticsSessions)} />
              <MiniStat label="Exits" value={n(journey.evidence.summary.analyticsExits)} />
            </div>
            <div className="mt-4 rounded-xl border border-border/70 bg-muted/20 p-3">
              <p className="text-xs leading-5 text-muted-foreground">{journey.evidence.summary.note}</p>
              <p className="mt-1 text-[11px] leading-5 text-muted-foreground">
                {journey.evidence.summary.completedSources} of {journey.evidence.summary.totalSources} sources have usable evidence.
              </p>
            </div>

            {deepRun.stage !== "idle" ? (
              <div className="mt-4 rounded-xl border border-border/70 bg-background/60 p-3" aria-live="polite">
                <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">Deep run</p>
                <ol className="mt-2 flex flex-col gap-2">
                  <li
                    className={cn(
                      "flex items-center gap-2 text-sm",
                      readingFailed ? "text-amber-600 dark:text-amber-400" : readingActive ? "text-foreground" : "text-muted-foreground",
                    )}
                  >
                    {readingDone ? (
                      <CheckCircle2 className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden />
                    ) : readingActive ? (
                      <Loader2 className="size-4 shrink-0 animate-spin text-primary" aria-hidden />
                    ) : readingFailed ? (
                      <CircleAlert className="size-4 shrink-0 text-amber-500" aria-hidden />
                    ) : (
                      <Circle className="size-4 shrink-0" aria-hidden />
                    )}
                    <span>Read {siteName} and refresh the assessment</span>
                  </li>
                  <li
                    className={cn(
                      "flex items-center gap-2 text-sm",
                      auditFailed ? "text-amber-600 dark:text-amber-400" : auditActive ? "text-foreground" : "text-muted-foreground",
                    )}
                  >
                    {auditDone ? (
                      <CheckCircle2 className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden />
                    ) : auditActive ? (
                      <Loader2 className="size-4 shrink-0 animate-spin text-primary" aria-hidden />
                    ) : auditFailed ? (
                      <CircleAlert className="size-4 shrink-0 text-amber-500" aria-hidden />
                    ) : (
                      <Circle className="size-4 shrink-0" aria-hidden />
                    )}
                    <span>Deep SEO audit</span>
                  </li>
                  <li
                    className={cn(
                      "flex items-center gap-2 text-sm",
                      reportFailed ? "text-amber-600 dark:text-amber-400" : reportActive ? "text-foreground" : "text-muted-foreground",
                    )}
                  >
                    {reportDone ? (
                      <CheckCircle2 className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden />
                    ) : reportActive ? (
                      <Loader2 className="size-4 shrink-0 animate-spin text-primary" aria-hidden />
                    ) : reportFailed ? (
                      <CircleAlert className="size-4 shrink-0 text-amber-500" aria-hidden />
                    ) : (
                      <Circle className="size-4 shrink-0" aria-hidden />
                    )}
                    <span>Write the AI report</span>
                  </li>
                </ol>
                {deepRun.message ? (
                  <p
                    className={cn(
                      "mt-3 text-xs leading-5",
                      deepRun.stage === "failed" ? "text-amber-600 dark:text-amber-400" : "text-muted-foreground",
                    )}
                  >
                    {deepRun.message}
                  </p>
                ) : null}
              </div>
            ) : null}

            <div className="mt-4">
              <StageFooter
                next={nextStageFor("discover")}
                note={
                  journey.evidence.summary.canContinue
                    ? "The next stage compares this fresh evidence with the stored assessment."
                    : "Read the site or complete the assessment first; the next stage has no evidence to compare."
                }
                onContinue={() => completeAndGo("understand")}
              />
            </div>
          </SectionCard>
        </div>
      ) : null}

      {active === "understand" && subview === "understand" ? (
        <SectionCard
          icon={BookOpenCheck}
          title="The strict AI report"
          description="The score, findings, risks and next actions produced from the fresh crawl, search sample, analytics and business context. No previous scan summary is shown here."
          actions={
            <SeoBriefDownloadButton
              businessId={businessId}
              input={{
                businessName: journey.hostname ?? "the site",
                siteUrl: auditPanel.latest?.url ?? (journey.hostname ? `https://${journey.hostname}` : ""),
                journey,
                reading,
                assessment,
                audit: auditPanel.latest,
              }}
            />
          }
        >
          {!journey.analysis && !journey.analysisRaw ? (
            <StageEmpty
              icon={FileText}
              title="The AI report is not ready yet"
              description={
                auditPanel.latest
                  ? "The crawl is saved, but the strict AI report was not produced. Retry only the report — Atai writes it from the saved crawl, search sample and score, so the website is not crawled again."
                  : "Run the deep audit in Discover & Scan. It reads the site, crawls it, samples search, gathers analytics and writes the strict AI report."
              }
              action={
                <div className="flex flex-wrap gap-2">
                  {auditPanel.latest ? (
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => void retryReport()}
                      disabled={reportBusy || !auditPanel.ready}
                    >
                      {reportBusy ? (
                        <Loader2 className="mr-2 size-3.5 animate-spin" aria-hidden />
                      ) : (
                        <RefreshCw className="mr-2 size-3.5" aria-hidden />
                      )}
                      Retry AI report only
                    </Button>
                  ) : null}
                  <Button type="button" size="sm" variant={auditPanel.latest ? "outline" : "default"} onClick={() => goTo("discover")}>
                    Open Discover &amp; Scan
                  </Button>
                </div>
              }
            />
          ) : (
            <div className="flex flex-col gap-5">
              {journey.analysis ? (
                <SeoAnalysisPanel
                  analysis={journey.analysis}
                  score={journey.evidence.summary.seoScore}
                  pagesCrawled={journey.evidence.summary.pagesCrawled ?? 0}
                  failedChecks={journey.evidence.summary.failedChecks}
                  businessId={businessId}
                />
              ) : (
                <RawSeoAnalysisPanel
                  raw={journey.analysisRaw ?? ""}
                  model={journey.analysisModel}
                  parseIssue={journey.analysisParseIssue}
                />
              )}

              <StageFooter
                next={nextStageFor("understand")}
                note={
                  nextStageFor("understand")?.available
                    ? "The diagnosis connects the fresh crawl with the visitor behaviour."
                    : nextStageFor("understand")?.blockedReason ?? "Run the SEO crawl before the diagnosis."
                }
                onContinue={() => setSubview("diagnose")}
              />
            </div>
          )}
        </SectionCard>
      ) : null}

      {active === "understand" && subview === "diagnose" ? (
        <SectionCard
          icon={BarChart3}
          title="What is happening and what may be holding it back"
          description="One view of this window: the bottleneck, the numbers behind it, the live search sample and each page."
        >
          {!journey.diagnosis.available ? (
            <StageEmpty
              icon={SearchCheck}
              title="The diagnosis needs a completed crawl"
              description={journey.diagnosis.blockedReason ?? "Run the SEO crawl in Discover & Scan."}
              action={
                <Button type="button" size="sm" onClick={() => goTo("discover")}>
                  Go to Discover & Scan
                </Button>
              }
            />
          ) : (
            <div className="flex flex-col gap-5">
              <SeoDiagnosisPanel diagnosis={journey.diagnosis} />

              <StageFooter
                next={nextStageFor("diagnose")}
                note={
                  nextStageFor("diagnose")?.available
                    ? "The next section turns the diagnosis into improvements that the evidence supports."
                    : nextStageFor("diagnose")?.blockedReason ?? "No evidence-backed opportunities are available yet."
                }
                onContinue={() => setSubview("opportunities")}
              />
            </div>
          )}
        </SectionCard>
      ) : null}

      {active === "understand" && subview === "opportunities" ? (
        <SectionCard
          icon={Target}
          title="Where improvement is supported by evidence"
          description="Each opportunity is tied to a finding, a page or a visitor behaviour. It is not a generic best-practice list."
        >
          {journey.opportunities.length === 0 ? (
            <StageEmpty
              icon={Target}
              title="No opportunity is supported by the current evidence yet"
              description="Run the crawl and collect a little analytics before asking for a plan. Atai will not invent opportunities from an empty report."
              action={
                <Button type="button" size="sm" onClick={() => goTo("discover")}>
                  Go to Discover & Scan
                </Button>
              }
            />
          ) : (
            <div className="flex flex-col gap-4">
              <p className="text-xs leading-5 text-muted-foreground">
                {journey.opportunities.length} opportunit{journey.opportunities.length === 1 ? "y" : "ies"} supported by the
                current evidence. Priority reflects impact, affected pages and available evidence — not a fabricated revenue
                estimate.
              </p>
              <div>
                {journey.opportunities.map((opportunity) => (
                  <OpportunityCard key={opportunity.id} opportunity={opportunity} onRequest={() => beginOpportunity(opportunity)} />
                ))}
              </div>
              <StageFooter
                next={nextStageFor("opportunities")}
                note={
                  nextStageFor("opportunities")?.available
                    ? "The final section asks the co-founder to turn an opportunity into a detailed suggestion file."
                    : nextStageFor("opportunities")?.blockedReason ?? "The suggestion workspace opens when opportunities exist."
                }
                onContinue={() => setSubview("suggestions")}
              />
            </div>
          )}
        </SectionCard>
      ) : null}

      {active === "understand" && subview === "suggestions" ? (
        <div className="flex flex-col gap-5">
          <SectionCard
            icon={Sparkles}
            title="Ask the SEO Specialist for a suggestion file"
            description="The co-founder investigates the page or website and writes a persistent file with evidence, a plan, expected outcomes and a verification plan. Generating it does not change the website."
          >
            <div className="flex flex-col gap-5">
              <div className="rounded-xl border border-border/70 bg-muted/20 p-3">
                <p className="text-sm leading-6">
                  The co-founder can investigate a specific page, a particular problem or the entire website. Every request
                  uses the latest available evidence and records the snapshot it used.
                </p>
                <p className="mt-1 text-[11px] leading-5 text-muted-foreground">
                  Generating a suggestion uses one co-founder message and does not execute any change.
                </p>
              </div>

              {draft ? (
                <div className="rounded-xl border border-primary/30 bg-primary/5 p-3">
                  <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-primary">Prepared request</p>
                  <p className="mt-1 text-sm leading-6">{draft.request}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => void requestSuggestion({ ...draft, key: `draft-${draft.scope}-${draft.pagePath ?? draft.focus ?? "site"}` })}
                      disabled={busyRequest !== null}
                    >
                      {busyRequest ? "Starting…" : "Generate suggestion file"}
                    </Button>
                    <Button type="button" size="sm" variant="ghost" onClick={() => setDraft(null)} disabled={busyRequest !== null}>
                      Cancel
                    </Button>
                  </div>
                </div>
              ) : null}

              <div className="grid gap-3 sm:grid-cols-2">
                <Button
                  type="button"
                  onClick={() =>
                    void requestSuggestion({
                      scope: "site",
                      request: "Produce an overall website improvement plan from the current evidence. Consider the relationships between the findings instead of treating each issue independently.",
                      key: "site",
                    })
                  }
                  disabled={busyRequest !== null}
                  className="h-auto justify-start whitespace-normal py-3 text-left"
                >
                  <Globe className="size-4 shrink-0" />
                  Get Overall Website Improvement Plan
                </Button>
                {FOCUS_REQUESTS.map((focus) => (
                  <Button
                    key={focus.id}
                    type="button"
                    variant="outline"
                    onClick={() => void requestSuggestion({ scope: "focus", focus: focus.label, request: focus.request, key: focus.id })}
                    disabled={busyRequest !== null}
                    className="h-auto justify-start whitespace-normal py-3 text-left"
                  >
                    <SearchCheck className="size-4 shrink-0" />
                    {focus.label}
                  </Button>
                ))}
              </div>

              <div className="border-t border-border/70 pt-4">
                <h3 className="text-sm font-semibold">Page-specific suggestions</h3>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">
                  The co-founder receives the page's URL, title, content, crawl findings, search sample and analytics.
                </p>
                {journey.diagnosis.pages.length ? (
                  <div className="mt-3 grid gap-2 sm:grid-cols-2">
                    {journey.diagnosis.pages.map((page) => (
                      <Button
                        key={page.path}
                        type="button"
                        variant="outline"
                        onClick={() =>
                          void requestSuggestion({
                            scope: "page",
                            pagePath: page.path,
                            request: `Investigate ${page.path} and produce a detailed suggestion file for this page.`,
                            key: `page-${page.path}`,
                          })
                        }
                        disabled={busyRequest !== null}
                        className="h-auto justify-start whitespace-normal py-3 text-left"
                      >
                        <FileText className="size-4 shrink-0" />
                        Get Suggestion for {page.path}
                      </Button>
                    ))}
                  </div>
                ) : (
                  <p className="mt-2 text-sm text-muted-foreground">No page-level evidence is available yet.</p>
                )}
              </div>

              <div className="border-t border-border/70 pt-4">
                <h3 className="text-sm font-semibold">Describe your own request</h3>
                <textarea
                  value={customRequest}
                  onChange={(event) => setCustomRequest(event.target.value)}
                  rows={3}
                  maxLength={1_000}
                  aria-label="Describe the suggestion you want the co-founder to investigate"
                  placeholder="For example: investigate why visitors leave the pricing page before starting a trial."
                  className="mt-2 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm leading-6 outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
                <Button
                  type="button"
                  size="sm"
                  className="mt-2"
                  onClick={() => {
                    const request = customRequest.trim()
                    if (!request) return
                    void requestSuggestion({ scope: "custom", request, key: `custom-${request.slice(0, 40)}` })
                  }}
                  disabled={busyRequest !== null || !customRequest.trim()}
                >
                  <Sparkles className="size-3.5" />
                  Generate custom suggestion file
                </Button>
              </div>
            </div>
          </SectionCard>

          <SectionCard
            icon={FileText}
            title="Suggestion files"
            description="Generated files are kept here, with the evidence snapshot they used. They are proposals, not proof that anything was implemented."
            actions={<Chip>{suggestions.length} file{suggestions.length === 1 ? "" : "s"}</Chip>}
          >
            {suggestionsError ? (
              <p className="mb-3 rounded-xl border border-amber-500/30 bg-amber-500/5 p-3 text-xs leading-5 text-muted-foreground">
                {suggestionsError} The request controls above still work.
              </p>
            ) : null}
            {suggestionsLoading ? (
              <div className="flex flex-col gap-2" aria-busy="true" aria-live="polite">
                <p className="text-sm text-muted-foreground">Loading saved suggestion files…</p>
                <div className="h-12 animate-pulse rounded-xl bg-muted/40" />
                <div className="h-12 animate-pulse rounded-xl bg-muted/40" />
              </div>
            ) : suggestions.length === 0 ? (
              <p className="text-sm leading-6 text-muted-foreground">
                No suggestion file has been generated yet. Choose a page, a focused request or the whole website above.
              </p>
            ) : (
              <div className="flex flex-col gap-4">
                <ul className="flex flex-col gap-2">
                  {suggestions.map((suggestion) => (
                    <li key={suggestion.id} className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => selectSuggestion(suggestion.id)}
                        className={cn(
                          "flex min-w-0 flex-1 flex-wrap items-center gap-2 rounded-xl border p-3 text-left transition-colors",
                          selected === suggestion.id ? "border-primary/40 bg-primary/5" : "border-border/70 hover:bg-muted/40",
                        )}
                      >
                        <SuggestionStatusChip suggestion={suggestion} />
                        <span className="min-w-0 flex-1 break-words text-sm font-medium">{suggestion.title}</span>
                        <span className="text-[10px] text-muted-foreground">{formatTimestamp(suggestion.createdAt)}</span>
                      </button>
                      <SeoSpecialistButton
                        context={{
                          id: `suggestion-${suggestion.id}`,
                          kind: "suggestion",
                          title: suggestion.title,
                          status: suggestion.status,
                          path: suggestion.pagePath ?? suggestion.focus ?? null,
                          detail: `Scope: ${suggestion.scope}`,
                        }}
                      />
                    </li>
                  ))}
                </ul>
                <div className="border-t border-border/70 pt-4">
                  <SuggestionDetail
                    businessId={businessId}
                    detail={detail}
                    onRetry={
                      detail
                        ? () =>
                            void requestSuggestion({
                              scope: detail.scope,
                              ...(detail.pagePath ? { pagePath: detail.pagePath } : {}),
                              ...(detail.focus ? { focus: detail.focus } : {}),
                              request: detail.request,
                              key: `retry-${detail.id}`,
                            })
                        : undefined
                    }
                    retrying={busyRequest !== null}
                  />
                </div>
              </div>
            )}
          </SectionCard>

          <StageFooter
            note={
              allCompleted
                ? "Journey complete. Every stage is marked complete; you can reopen any completed stage from the journey rail."
                : "Finish this stage once you have the suggestion file you need. Completing it unlocks review of the whole journey."
            }
            {...(!allCompleted ? { actionLabel: "Complete stage", onAction: completeStage } : {})}
          />
        </div>
      ) : null}

      <SeoBudgetDialog
        open={budgetMode !== null}
        onOpenChange={(open) => {
          if (!open) {
            setBudgetMode(null)
            setBudgetOverride(null)
          }
        }}
        cost={budgetCost}
        mode={budgetMode ?? "shortfall"}
      />

      <Dialog
        open={engineIssue !== null}
        onOpenChange={(open) => {
          if (!open) setEngineIssue(null)
        }}
      >
        <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Do you want to change engines?</DialogTitle>
            <DialogDescription>
              The AI provider rejected this engine for the assessment. Nothing was invented and your evidence is saved.
              Switching engines is the fastest way forward; retrying the same one will not help.
            </DialogDescription>
          </DialogHeader>
          <EngineTroublePanel
            projectId={businessId}
            settingsNext={`/business/${businessId}/seo-conversion-audit`}
            {...(engineIssue?.engine ? { failedEngine: engineIssue.engine } : {})}
            {...(engineIssue?.reason ? { reason: engineIssue.reason } : {})}
            retrying={deepBusy}
            initialPicking
            onRetry={() => {
              setEngineIssue(null)
              void runDeepAudit()
            }}
          />
        </DialogContent>
      </Dialog>
    </div>
  )
}
