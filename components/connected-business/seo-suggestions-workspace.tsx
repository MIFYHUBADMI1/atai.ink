"use client"

import Link from "next/link"
import {
  Check,
  Copy,
  Download,
  FileText,
  Globe,
  Loader2,
  Search,
  Sparkles,
  TriangleAlert,
  Wand2,
} from "lucide-react"
import { useState, type ReactNode } from "react"
import { toast } from "sonner"

import { Chip } from "@/components/connected-business/page-ui"
import { SeoSpecialistButton } from "@/components/connected-business/seo-specialist-panel"
import { MarkdownRenderer } from "@/components/markdown-renderer"
import { Button, buttonVariants } from "@/components/ui/button"
import { LoadingButton } from "@/components/ui/loading-button"
import { formatTimestamp } from "@/lib/client/format"
import { cn } from "@/lib/utils"
import type { SeoSuggestionDoc, SeoSuggestionScope, SeoSuggestionSummary } from "@/lib/types/seo-suggestion"

export const SITE_SUGGESTION_ACTIONS = [
  {
    id: "site",
    label: "Overall website plan",
    description: "The findings read together, not one by one.",
    request:
      "Produce an overall website improvement plan from the current evidence. Consider the relationships between the findings instead of treating each issue independently.",
  },
  {
    id: "homepage_seo",
    label: "Improve homepage SEO",
    description: "Search performance and the conversion path.",
    request:
      "Investigate the homepage and produce a detailed suggestion file for its search performance and conversion path.",
  },
  {
    id: "search_visibility",
    label: "Improve search visibility",
    description: "Why the site may be hard to discover.",
    request:
      "Investigate why the site may be hard to discover in search and produce a detailed suggestion file for search visibility.",
  },
  {
    id: "conversions",
    label: "Lift conversions",
    description: "Where visitors stop before the goal.",
    request:
      "Investigate the website's conversion path and produce a detailed suggestion file for improving conversions.",
  },
  {
    id: "content",
    label: "Sharpen the content",
    description: "Pages that do not answer the query.",
    request:
      "Investigate the website content and produce a detailed suggestion file for making the pages clearer and more useful.",
  },
  {
    id: "visitor_exits",
    label: "Investigate visitor exits",
    description: "The pages where visitors leave.",
    request:
      "Investigate the pages where visitors leave and produce a detailed suggestion file for reducing harmful exits.",
  },
  {
    id: "growth_strategy",
    label: "Overall growth strategy",
    description: "One plan across search, content and conversion.",
    request: "Produce a detailed overall growth strategy grounded in the current website, search and analytics evidence.",
  },
] as const

const STATUS_LABEL: Record<SeoSuggestionSummary["status"], string> = {
  queued: "Queued",
  generating: "Writing",
  completed: "Ready",
  failed: "Failed",
}

const STATUS_TONE: Record<SeoSuggestionSummary["status"], "success" | "muted" | "warning" | "danger"> = {
  queued: "muted",
  generating: "muted",
  completed: "success",
  failed: "danger",
}

const IMPLEMENTATION_LABEL: Record<SeoSuggestionDoc["implementationStatus"], string> = {
  proposed: "Proposed",
  awaiting_approval: "Awaiting approval",
  approved: "Approved",
  in_progress: "In progress",
  completed: "Implemented",
  blocked: "Blocked",
}

export function scopeLabel(detail: Pick<SeoSuggestionDoc, "scope" | "pagePath" | "focus">): string {
  if (detail.scope === "page") return `Page ${detail.pagePath}`
  if (detail.scope === "focus") return detail.focus ?? "Focused request"
  if (detail.scope === "site") return "Whole website"
  return "Custom request"
}

/** The three numbers the document opens with, from evidence already collected. */
export interface SuggestionKpis {
  seoScore: number | null
  pagesCrawled: number | null
  exitRate: number | null
  windowDays: number
}

const LOADING_STEPS = [
  "Analysing the page crawl and analytics snapshot…",
  "Drafting the SEO and conversion plan…",
  "Formatting the suggestion file…",
]

export interface SuggestionRequestInput {
  scope: SeoSuggestionScope
  pagePath?: string
  focus?: string
  request?: string
  key: string
}

export function SeoSuggestionsWorkspace({
  businessId,
  suggestions,
  suggestionsLoading,
  suggestionsError,
  selected,
  detail,
  busyRequest,
  draft,
  onClearDraft,
  customRequest,
  onCustomRequest,
  onRequest,
  onSelect,
  pages,
  kpis,
  footer,
  canRequest = true,
}: {
  businessId: string
  suggestions: SeoSuggestionSummary[]
  suggestionsLoading: boolean
  suggestionsError: string | null
  selected: string | null
  detail: SeoSuggestionDoc | null
  busyRequest: string | null
  draft: { scope: SeoSuggestionScope; pagePath?: string; focus?: string; request: string } | null
  onClearDraft: () => void
  customRequest: string
  onCustomRequest: (value: string) => void
  onRequest: (input: SuggestionRequestInput) => void
  onSelect: (id: string) => void
  pages: Array<{ path: string }>
  kpis: SuggestionKpis
  footer: ReactNode
  canRequest?: boolean
}) {
  const [tab, setTab] = useState<"site" | "page">("site")
  const busy = busyRequest !== null

  return (
    <div className="flex flex-col gap-5">
      <div className="grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        {canRequest ? (
          <ActionHub
            tab={tab}
            onTab={setTab}
            busy={busy}
            busyKey={busyRequest}
            draft={draft}
            onClearDraft={onClearDraft}
            customRequest={customRequest}
            onCustomRequest={onCustomRequest}
            onRequest={onRequest}
            pages={pages}
          />
        ) : (
          <section className="min-w-0 rounded-xl border border-border bg-card p-4">
            <h3 className="text-sm font-semibold tracking-tight">Suggestion files</h3>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">
              Only the owner can ask the SEO Specialist for a new suggestion file. You can still read every saved file
              and use the evidence on this page.
            </p>
          </section>
        )}

        <div className="flex min-w-0 flex-col gap-3">
          {suggestionsError ? (
            <p className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-3 text-xs leading-5 text-muted-foreground">
              {suggestionsError} The request controls beside this list still work.
            </p>
          ) : null}
          <FileSwitcher
            suggestions={suggestions}
            loading={suggestionsLoading}
            selected={selected}
            detailLoading={Boolean(selected) && !detail && !busy}
            onSelect={onSelect}
          />
          <DocumentCanvas
            businessId={businessId}
            selected={selected}
            detail={detail}
            busy={busy}
            kpis={kpis}
            onRetry={
              detail
                ? () =>
                    onRequest({
                      scope: detail.scope,
                      ...(detail.pagePath ? { pagePath: detail.pagePath } : {}),
                      ...(detail.focus ? { focus: detail.focus } : {}),
                      request: detail.request,
                      key: `retry-${detail.id}`,
                    })
                : undefined
            }
          />
        </div>
      </div>
      {footer}
    </div>
  )
}

function ActionHub({
  tab,
  onTab,
  busy,
  busyKey,
  draft,
  onClearDraft,
  customRequest,
  onCustomRequest,
  onRequest,
  pages,
}: {
  tab: "site" | "page"
  onTab: (tab: "site" | "page") => void
  busy: boolean
  busyKey: string | null
  draft: { scope: SeoSuggestionScope; pagePath?: string; focus?: string; request: string } | null
  onClearDraft: () => void
  customRequest: string
  onCustomRequest: (value: string) => void
  onRequest: (input: SuggestionRequestInput) => void
  pages: Array<{ path: string }>
}) {
  return (
    <section className="min-w-0 rounded-xl border border-border bg-card">
      <header className="border-b border-border px-4 py-3.5">
        <div className="flex items-start gap-2.5">
          <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg border border-violet-500/25 bg-violet-500/10 text-violet-600 dark:text-violet-300">
            <Sparkles className="size-3.5" aria-hidden />
          </span>
          <div className="min-w-0">
            <h3 className="text-sm font-semibold tracking-tight">Ask the SEO Specialist</h3>
            <p className="mt-0.5 text-xs leading-5 text-muted-foreground">
              One target, the latest evidence, a persistent file. Generating it never changes the website.
            </p>
          </div>
        </div>
        <div
          role="tablist"
          aria-label="Suggestion target"
          className="mt-3 inline-flex w-full items-center rounded-lg border border-border bg-muted/40 p-0.5 sm:w-auto"
        >
          {(
            [
              ["site", `Site-wide · ${SITE_SUGGESTION_ACTIONS.length}`],
              ["page", `Page-specific · ${pages.length}`],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              role="tab"
              type="button"
              aria-selected={tab === value}
              onClick={() => onTab(value)}
              className={cn(
                "flex-1 whitespace-nowrap rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors sm:flex-none",
                tab === value ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </header>

      <div className="flex flex-col gap-3 px-4 py-3.5">
        {tab === "site" ? (
          <div className="grid gap-2 sm:grid-cols-2">
            {SITE_SUGGESTION_ACTIONS.map((action, index) => (
              <ActionCard
                key={action.id}
                featured={index === 0}
                icon={index === 0 ? <Globe className="size-3.5" aria-hidden /> : <Search className="size-3.5" aria-hidden />}
                title={action.label}
                description={action.description}
                disabled={busy}
                pending={busyKey === action.id}
                onClick={() =>
                  onRequest({
                    scope: index === 0 ? "site" : "focus",
                    ...(index === 0 ? {} : { focus: action.label }),
                    request: action.request,
                    key: action.id,
                  })
                }
              />
            ))}
          </div>
        ) : pages.length ? (
          <div className="grid gap-2 sm:grid-cols-2">
            {pages.map((page) => (
              <ActionCard
                key={page.path}
                icon={<FileText className="size-3.5" aria-hidden />}
                title={page.path}
                description="URL, title, content, crawl findings, search and analytics."
                disabled={busy}
                pending={busyKey === `page-${page.path}`}
                onClick={() =>
                  onRequest({
                    scope: "page",
                    pagePath: page.path,
                    request: `Investigate ${page.path} and produce a detailed suggestion file for this page.`,
                    key: `page-${page.path}`,
                  })
                }
              />
            ))}
          </div>
        ) : (
          <p className="rounded-lg border border-dashed border-border px-3 py-6 text-center text-xs text-muted-foreground">
            No page-level evidence yet. Pages appear here after the crawl.
          </p>
        )}

        {draft ? (
          <div className="rounded-lg border border-primary/30 bg-primary/5 p-3">
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-primary">Prepared request</p>
            <p className="mt-1 line-clamp-3 text-xs leading-5">{draft.request}</p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <LoadingButton
                type="button"
                size="sm"
                loading={busy}
                onClick={() =>
                  onRequest({ ...draft, key: `draft-${draft.scope}-${draft.pagePath ?? draft.focus ?? "site"}` })
                }
              >
                <Wand2 className="size-3.5" aria-hidden />
                Generate
              </LoadingButton>
              <Button loading={busy} type="button" size="sm" variant="ghost" onClick={onClearDraft} disabled={busy}>
                Cancel
              </Button>
            </div>
          </div>
        ) : null}

        <div className="rounded-xl border border-border bg-muted/20 p-1.5 transition-colors focus-within:border-primary/40">
          <label htmlFor="seo-custom-request" className="sr-only">
            Describe the suggestion you want the SEO Specialist to investigate
          </label>
          <textarea
            id="seo-custom-request"
            value={customRequest}
            onChange={(event) => onCustomRequest(event.target.value)}
            rows={3}
            maxLength={1_000}
            placeholder="Describe your own request — for example: find out why visitors leave the pricing page before starting a trial."
            className="w-full resize-none bg-transparent px-2.5 pt-2 text-sm leading-6 outline-none placeholder:text-muted-foreground/70"
          />
          <div className="flex flex-wrap items-center justify-between gap-2 px-1.5 pb-1">
            <span className="inline-flex items-center gap-1 rounded-full border border-border bg-background px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
              Cost: 20 credits
            </span>
            <LoadingButton
              type="button"
              size="sm"
              className="h-7"
              loading={busy}
              onClick={() => {
                const request = customRequest.trim()
                if (!request) return
                onRequest({ scope: "custom", request, key: `custom-${request.slice(0, 40)}` })
              }}
              disabled={!customRequest.trim()}
            >
              <Sparkles className="size-3.5" aria-hidden />
              Generate
            </LoadingButton>
          </div>
        </div>
      </div>
    </section>
  )
}

function ActionCard({
  icon,
  title,
  description,
  onClick,
  disabled,
  pending,
  featured,
}: {
  icon: ReactNode
  title: string
  description: string
  onClick: () => void
  disabled?: boolean
  pending?: boolean
  featured?: boolean
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled || pending}
      aria-busy={pending || undefined}
      className={cn(
        "group flex min-w-0 items-start gap-2 rounded-lg border p-2.5 text-left transition-all",
        "border-border bg-background hover:border-foreground/20 hover:shadow-sm",
        "disabled:cursor-not-allowed disabled:opacity-60",
        featured && "border-violet-500/30 bg-violet-500/5",
      )}
    >
      <span
        className={cn(
          "mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-md border border-border bg-muted/50 text-muted-foreground transition-colors group-hover:text-foreground",
          featured && "border-violet-500/25 bg-violet-500/10 text-violet-600 dark:text-violet-300",
        )}
      >
        {pending ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : icon}
      </span>
      <span className="min-w-0">
        <span className="block truncate text-xs font-semibold tracking-tight">{title}</span>
        <span className="mt-0.5 block text-[11px] leading-4 text-muted-foreground">{description}</span>
      </span>
    </button>
  )
}

function FileSwitcher({
  suggestions,
  loading,
  selected,
  detailLoading,
  onSelect,
}: {
  suggestions: SeoSuggestionSummary[]
  loading: boolean
  selected: string | null
  detailLoading: boolean
  onSelect: (id: string) => void
}) {
  return (
    <section className="min-w-0 rounded-xl border border-border bg-card">
      <header className="flex items-center justify-between gap-2 border-b border-border px-3.5 py-2.5">
        <h3 className="text-xs font-semibold tracking-tight">Suggestion files</h3>
        <Chip>{suggestions.length}</Chip>
      </header>
      {loading ? (
        <div className="flex flex-col gap-2 p-3" aria-busy="true" aria-live="polite">
          <span className="sr-only">Loading saved suggestion files…</span>
          <div className="h-11 animate-pulse rounded-lg bg-muted/50" />
          <div className="h-11 animate-pulse rounded-lg bg-muted/50" />
        </div>
      ) : suggestions.length === 0 ? (
        <p className="px-3.5 py-4 text-xs leading-5 text-muted-foreground">
          No file yet. Pick a target on the left and the file appears here.
        </p>
      ) : (
        <ul className="grid max-h-[15rem] gap-2 overflow-y-auto p-3 sm:grid-cols-2">
          {suggestions.map((suggestion) => (
            <li key={suggestion.id} className="min-w-0">
              <div
                className={cn(
                  "flex min-w-0 flex-col gap-1.5 rounded-lg border p-2.5 transition-all",
                  selected === suggestion.id
                    ? "border-primary/40 bg-primary/5 shadow-sm"
                    : "border-border bg-background hover:border-foreground/20 hover:shadow-sm",
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <Chip tone={STATUS_TONE[suggestion.status]}>
                    {suggestion.status === "completed" ? "● " : ""}
                    {STATUS_LABEL[suggestion.status]}
                  </Chip>
                  <span className="shrink-0 text-[10px] text-muted-foreground">{formatTimestamp(suggestion.createdAt)}</span>
                </div>
                <button
                  type="button"
                  onClick={() => onSelect(suggestion.id)}
                  className="min-w-0 text-left"
                  aria-current={selected === suggestion.id ? "true" : undefined}
                  aria-busy={detailLoading && selected === suggestion.id ? true : undefined}
                >
                  <span className="flex items-center gap-1.5 truncate text-xs font-medium">
                    {detailLoading && selected === suggestion.id ? (
                      <Loader2 className="size-3 shrink-0 animate-spin text-primary" aria-hidden />
                    ) : null}
                    <span className="truncate">{suggestion.title}</span>
                  </span>
                  {scopeLabel(suggestion) === suggestion.title ? null : (
                    <span className="mt-0.5 block truncate text-[10px] text-muted-foreground">
                      {scopeLabel(suggestion)}
                    </span>
                  )}
                </button>
                <SeoSpecialistButton
                  className="self-start"
                  context={{
                    id: `suggestion-${suggestion.id}`,
                    kind: "suggestion",
                    title: suggestion.title,
                    status: suggestion.status,
                    path: suggestion.pagePath ?? suggestion.focus ?? null,
                    detail: `Scope: ${suggestion.scope}`,
                  }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function KpiStrip({ kpis }: { kpis: SuggestionKpis }) {
  const items = [
    { label: "SEO score", value: kpis.seoScore === null ? "—" : `${kpis.seoScore}/100` },
    { label: "Pages crawled", value: kpis.pagesCrawled === null ? "—" : String(kpis.pagesCrawled) },
    {
      label: `Exit rate · ${kpis.windowDays}d`,
      value: kpis.exitRate === null ? "—" : `${Math.round(kpis.exitRate * 100)}%`,
    },
  ]
  return (
    <div className="grid grid-cols-3 gap-2 px-4 pb-3 pt-3">
      {items.map((item) => (
        <div key={item.label} className="rounded-lg border border-border bg-muted/20 px-2.5 py-2">
          <p className="truncate text-[10px] font-medium uppercase tracking-[0.12em] text-muted-foreground">{item.label}</p>
          <p className="mt-0.5 text-base font-semibold tabular-nums tracking-tight">{item.value}</p>
        </div>
      ))}
    </div>
  )
}

function LoadingCanvas() {
  return (
    <div className="flex flex-col gap-3 p-4" aria-live="polite" aria-busy="true">
      <div className="flex items-center gap-2 text-xs font-medium">
        <Loader2 className="size-3.5 animate-spin text-primary" aria-hidden />
        Writing the suggestion file…
      </div>
      <ol className="flex flex-col gap-1.5">
        {LOADING_STEPS.map((step, index) => (
          <li
            key={step}
            className="flex items-center gap-2 rounded-lg border border-border bg-muted/20 px-2.5 py-1.5 text-[11px] text-muted-foreground"
          >
            <span
              className="size-1.5 animate-pulse rounded-full bg-primary"
              style={{ animationDelay: `${index * 180}ms` }}
              aria-hidden
            />
            {step}
          </li>
        ))}
      </ol>
      <div className="flex flex-col gap-2">
        <div className="h-3 w-2/5 animate-pulse rounded bg-muted" />
        <div className="h-2.5 w-full animate-pulse rounded bg-muted/80" />
        <div className="h-2.5 w-11/12 animate-pulse rounded bg-muted/80" />
        <div className="h-2.5 w-4/5 animate-pulse rounded bg-muted/70" />
        <div className="mt-2 h-24 w-full animate-pulse rounded-lg bg-muted/50" />
      </div>
    </div>
  )
}

function DocumentCanvas({
  businessId,
  selected,
  detail,
  busy,
  kpis,
  onRetry,
}: {
  businessId: string
  selected: string | null
  detail: SeoSuggestionDoc | null
  busy: boolean
  kpis: SuggestionKpis
  onRetry?: () => void
}) {
  const [copied, setCopied] = useState(false)
  const [copying, setCopying] = useState(false)

  if (busy) {
    return (
      <section className="min-w-0 overflow-hidden rounded-xl border border-border bg-card">
        <LoadingCanvas />
      </section>
    )
  }

  if (!detail) {
    if (selected) {
      return (
        <section
          className="flex min-h-64 min-w-0 flex-col items-center justify-center gap-1.5 rounded-xl border border-border bg-card px-6 py-10 text-center"
          aria-busy="true"
          aria-live="polite"
        >
          <Loader2 className="size-5 animate-spin text-primary" aria-hidden />
          <p className="text-sm font-medium">Opening the file…</p>
          <p className="max-w-sm text-xs leading-5 text-muted-foreground">
            Loading the suggestion the specialist wrote for this business.
          </p>
        </section>
      )
    }
    return (
      <section className="flex min-h-64 min-w-0 flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-border bg-card px-6 py-10 text-center">
        <FileText className="size-5 text-muted-foreground" aria-hidden />
        <p className="text-sm font-medium">No file open</p>
        <p className="max-w-sm text-xs leading-5 text-muted-foreground">
          Choose a target on the left, or open a saved file above. The document opens here.
        </p>
      </section>
    )
  }

  const ready = detail.status === "completed" && Boolean(detail.content)

  async function copy() {
    if (!detail?.content || copying) return
    setCopying(true)
    try {
      await navigator.clipboard.writeText(detail.content)
      setCopied(true)
      toast.success("Markdown copied.")
      window.setTimeout(() => setCopied(false), 1600)
    } catch {
      toast.error("The markdown could not be copied.")
    } finally {
      setCopying(false)
    }
  }

  // The reader owns its own height. A long file scrolls inside the canvas
  // instead of stretching the page, so the action hub never drifts away.
  return (
    <section className="flex min-h-0 min-w-0 flex-col overflow-hidden rounded-xl border border-border bg-card lg:h-[calc(100dvh-8rem)] lg:max-h-[70dvh]">
      <header className="shrink-0 border-b border-border bg-card">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
          <div className="min-w-0">
            <h3 className="truncate text-sm font-semibold tracking-tight">{detail.title}</h3>
            <p className="mt-0.5 truncate text-[10px] text-muted-foreground">
              {scopeLabel(detail) === detail.title ? null : (
                <>
                  <span className="font-medium text-foreground/70">Scope</span> · {scopeLabel(detail)}
                  <span className="mx-1.5">·</span>
                </>
              )}
              {formatTimestamp(detail.createdAt)}
              <span className="mx-1.5">·</span>
              {IMPLEMENTATION_LABEL[detail.implementationStatus]}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <LoadingButton
              type="button"
              size="sm"
              variant="outline"
              className="h-7"
              loading={copying}
              onClick={() => void copy()}
              disabled={!ready}
            >
              {copied ? <Check className="size-3.5" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
              Copy markdown
            </LoadingButton>
            <Link
              href={`/api/businesses/${businessId}/seo-suggestions/${detail.id}?format=markdown`}
              className={cn(buttonVariants({ variant: "outline", size: "sm" }), "h-7")}
            >
              <Download className="size-3.5" aria-hidden />
              Download .md
            </Link>
            <SeoSpecialistButton
              context={{
                id: `suggestion-${detail.id}`,
                kind: "suggestion",
                title: detail.title,
                status: detail.status,
                path: detail.pagePath ?? detail.focus ?? null,
                detail: `Scope: ${scopeLabel(detail)}`,
              }}
            />
          </div>
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <KpiStrip kpis={kpis} />

        {detail.status === "failed" ? (
          <div className="mx-4 mb-4 rounded-lg border border-amber-500/30 bg-amber-500/5 p-3">
            <p className="flex items-start gap-2 text-sm leading-6">
              <TriangleAlert className="mt-0.5 size-4 shrink-0 text-amber-500" aria-hidden />
              <span>{detail.error ?? "The suggestion file could not be generated."}</span>
            </p>
            {onRetry ? (
              <LoadingButton type="button" size="sm" variant="outline" className="mt-2" loading={busy} onClick={onRetry}>
                Try again
              </LoadingButton>
            ) : null}
          </div>
        ) : detail.status !== "completed" ? (
          <p className="px-4 pb-4 text-sm leading-6 text-muted-foreground">
            The SEO Specialist is writing this file from the evidence snapshot it captured. This page updates when it finishes.
          </p>
        ) : (
          <div className="animate-in fade-in-0 border-t border-border px-5 py-4 duration-300">
            <MarkdownRenderer variant="document">{detail.content ?? ""}</MarkdownRenderer>
          </div>
        )}
      </div>

      <footer className="shrink-0 border-t border-border bg-muted/20 px-4 py-3">
        <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">Evidence used</p>
        <ul className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5">
          {detail.evidence.sources.map((source) => (
            <li key={`${source.type}-${source.label}`} className="flex items-center gap-1.5 text-[11px]">
              <Chip
                tone={source.completeness === "unavailable" ? "warning" : source.completeness === "complete" ? "success" : "muted"}
              >
                {source.completeness}
              </Chip>
              <span className="font-medium">{source.label}</span>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-[10px] leading-4 text-muted-foreground">
          This snapshot is kept with the file. A later crawl does not rewrite it, and generating a file never changes the site.
        </p>
      </footer>
    </section>
  )
}
