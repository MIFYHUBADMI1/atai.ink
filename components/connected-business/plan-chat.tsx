"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect, useRef, useState } from "react"
import {
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  RefreshCw,
  Sparkles,
  Square,
  X,
} from "lucide-react"

import { CofounderActionCard } from "@/components/cofounder/action-cards"
import { CofounderMarkdown } from "@/components/cofounder/markdown"
import { PromptContextChip } from "@/components/cofounder/prompt-context"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { sendCofounderStream } from "@/lib/client/cofounder-stream"
import { formatNumber } from "@/lib/client/format"
import { parseUserPrompt } from "@/lib/cofounder/prompt-scaffold"
import type { CofounderConversationMessage } from "@/lib/cofounder/types"
import {
  HORIZON_LABEL,
  destinationForTool,
  planPromptFor,
  type PlanPriority,
} from "@/lib/connected-business/plan-view"
import { cn } from "@/lib/utils"

const OPENERS = [
  "What should I fix first on my site?",
  "Write a homepage headline in my voice.",
  "Where should I look for my first customers?",
] as const

const MAX_MESSAGE = 8_000
const WARN_AT = 7_600

export interface PlanChatContext {
  assessmentStatus: string
  assessmentActionLabel: string
  assessmentHref: string
  hasAssessment: boolean
  seoStatus: string
  seoActionLabel: string
  seoHref: string
  seoState: "complete" | "failed" | "none"
  seoIssueCount: number
}

const DEFAULT_CONTEXT: PlanChatContext = {
  assessmentStatus: "Not read yet",
  assessmentActionLabel: "Read my site",
  assessmentHref: "#",
  hasAssessment: false,
  seoStatus: "Not run",
  seoActionLabel: "Open audit",
  seoHref: "#",
  seoState: "none",
  seoIssueCount: 0,
}

const STATE_LABELS: Record<string, string> = {
  specification_ready: "Specification Ready",
  plan_ready: "Plan Ready",
  analysis_complete: "Analysis Complete",
  analysis_failed: "Analysis Failed",
  pending_plan: "Plan Pending",
  build_complete: "Build Complete",
  build_failed: "Build Failed",
  awaiting_build_confirmation: "Awaiting Build Confirmation",
  deployment_failed: "Deployment Failed",
}
const STATE_PATTERN = new RegExp(`\\b(${Object.keys(STATE_LABELS).join("|")})\\b`, "g")

/** A model occasionally echoes a project state id in prose; the founder should
 * read a label, never `specification_ready`. */
function humanizeStateTokens(content: string): string {
  return content.replace(STATE_PATTERN, (token) => STATE_LABELS[token] ?? token)
}

function AssistantAvatar() {
  return (
    <div className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full border border-slate-200 bg-white text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">
      <Sparkles className="size-3" aria-hidden />
    </div>
  )
}

interface PlanNotice {
  text: string
  href?: string
  label?: string
}

/**
 * The growth planner.
 *
 * It is the same co-founder, on the operate surface: `currentSurface:
 * "business"` removes every build, deploy and plan-at-build tool, so the only
 * things it can propose are marketing, content, campaigns and growth tasks —
 * each of which still needs the founder's explicit approval.
 *
 * The transport is the workspace's NDJSON stream, not a long request: the
 * founder sees the reply arrive, can stop it, and keeps whatever was written.
 */
export function PlanChat({
  businessId,
  initialConversationId,
  initialMessages,
  priorities,
  context = DEFAULT_CONTEXT,
  engineName,
  creditsPerMessage,
  settingsHref,
  allPrioritiesHref,
}: {
  businessId: string
  initialConversationId: string | null
  initialMessages: CofounderConversationMessage[]
  priorities: PlanPriority[]
  context?: PlanChatContext
  engineName: string
  creditsPerMessage: number
  settingsHref: string
  allPrioritiesHref: string
}) {
  const [messages, setMessages] = useState<CofounderConversationMessage[]>(initialMessages)
  const [conversationId, setConversationId] = useState<string | null>(initialConversationId)
  const [draft, setDraft] = useState("")
  const [busy, setBusy] = useState(false)
  const [streamingText, setStreamingText] = useState("")
  const [stoppedText, setStoppedText] = useState("")
  const [stepLabel, setStepLabel] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [failed, setFailed] = useState<string | null>(null)
  const [notice, setNotice] = useState<PlanNotice | null>(null)

  const router = useRouter()
  const controllerRef = useRef<AbortController | null>(null)
  const streamingRef = useRef("")
  const stickRef = useRef(false)
  const freshRef = useRef(initialMessages.length === 0)
  const scrollRef = useRef<HTMLDivElement | null>(null)
  const composerRef = useRef<HTMLTextAreaElement | null>(null)

  // Follow new output only while the founder is at the bottom; the first
  // render of a saved thread stays where they left it.
  useEffect(() => {
    if (!stickRef.current) return
    const viewport = scrollRef.current
    if (viewport) viewport.scrollTop = viewport.scrollHeight
  }, [messages, streamingText])

  useEffect(() => {
    return () => controllerRef.current?.abort()
  }, [])

  async function send(explicit?: string) {
    const message = (explicit ?? draft).trim()
    if (!message || busy) return
    if (message.length > MAX_MESSAGE) {
      setError("That message is too long. Keep it under 8,000 characters.")
      return
    }

    const tempId = `local_${Date.now()}`
    const optimistic: CofounderConversationMessage = {
      id: tempId,
      role: "user",
      content: message,
      at: Date.now(),
    }

    setMessages((current) => [...current, optimistic])
    setDraft("")
    setError(null)
    setFailed(null)
    setNotice(null)
    setStreamingText("")
    setStoppedText("")
    streamingRef.current = ""
    setStepLabel(null)
    setBusy(true)
    stickRef.current = true

    const controller = new AbortController()
    controllerRef.current = controller
    const fresh = freshRef.current

    try {
      const done = await sendCofounderStream({
        message,
        ...(conversationId ? { conversationId } : {}),
        scope: { kind: "business", id: businessId },
        currentRoute: `/business/${businessId}/plan`,
        signal: controller.signal,
        onDelta: (text) => {
          streamingRef.current += text
          setStreamingText(streamingRef.current)
        },
        onStep: (step) => setStepLabel(step.label),
      })

      setConversationId(done.conversationId)
      setMessages((current) => {
        const withoutOptimistic = current.filter((item) => item.id !== tempId)
        const known = new Set(withoutOptimistic.map((item) => item.id))
        return [...withoutOptimistic, ...done.messages.filter((item) => !known.has(item.id))]
      })
      setStreamingText("")
      setStoppedText("")
      streamingRef.current = ""
      if (fresh) {
        // The URL must name the thread a refresh should reopen; `?new=1`
        // would otherwise create another empty one on the next load.
        freshRef.current = false
        router.replace(
          `/business/${businessId}/plan?thread=${encodeURIComponent(done.conversationId)}`,
        )
      }
    } catch (cause) {
      const code = (cause as { code?: string }).code

      if (code === "STOPPED") {
        // The server keeps and charges what was written; keep it on screen
        // until the next turn, when the persisted transcript replaces it.
        setStoppedText(streamingRef.current)
        setStreamingText("")
        streamingRef.current = ""
        return
      }

      setMessages((current) => current.filter((item) => item.id !== tempId))
      setStreamingText("")
      streamingRef.current = ""
      setDraft((current) => (current.trim() ? current : message))

      // The credit dialog explains a shortfall; a second red line is noise.
      if (code === "INSUFFICIENT_CREDITS") return

      // The failed bubble carries the retry; the draft is already restored.
      setFailed(message)
    } finally {
      setBusy(false)
      setStepLabel(null)
      controllerRef.current = null
    }
  }

  function stop() {
    controllerRef.current?.abort()
  }

  function planPriority(priority: PlanPriority) {
    if (busy) return
    setDraft(planPromptFor(priority))
    setFailed(null)
    setError(null)
    setNotice(null)
    requestAnimationFrame(() => composerRef.current?.focus())
  }

  function handleActionResolved(resolution: "approved" | "rejected", toolName: string) {
    // The card itself already says "Rejected — nothing was changed."
    if (resolution === "rejected") return
    const destination = destinationForTool(toolName, businessId)
    setNotice({
      text: "Approved. Running now — view progress in",
      href: destination.href,
      label: destination.label,
    })
  }

  const messageMetadata = `${engineName} · ${
    creditsPerMessage === 0 ? "free" : `${formatNumber(creditsPerMessage)} credits per message`
  }`
  const quickStarts =
    priorities.length > 0
      ? priorities.slice(0, 3).map((priority) => ({
          label: priority.title,
          prompt: planPromptFor(priority),
        }))
      : OPENERS.map((opener) => ({ label: opener, prompt: opener }))
  const assessmentDotClass = context.hasAssessment ? "bg-emerald-500" : "bg-amber-500"
  const seoDotClass =
    context.seoState === "complete"
      ? context.seoIssueCount > 0
        ? "bg-amber-500"
        : "bg-emerald-500"
      : context.seoState === "failed"
        ? "bg-rose-500"
        : "bg-slate-300 dark:bg-slate-600"

  return (
    <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px]">
      <section
        className="flex min-h-[60vh] min-w-0 flex-col lg:min-h-0"
        aria-label="Plan conversation"
      >
        <div
          ref={scrollRef}
          role="log"
          aria-live="polite"
          aria-relevant="additions text"
          onScroll={() => {
            const viewport = scrollRef.current
            if (!viewport) return
            stickRef.current =
              viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight < 80
          }}
          className="flex-1 overflow-y-auto px-4 py-6 sm:px-6"
        >
          <div className="mx-auto flex min-h-[50vh] w-full max-w-3xl flex-col gap-6 lg:min-h-full">
            {messages.length === 0 && !busy ? (
              <div className="flex flex-1 flex-col items-center justify-center px-2 py-10 text-center">
                <div className="grid size-10 place-items-center rounded-full border border-slate-200 bg-white text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">
                  <Sparkles className="size-4" aria-hidden />
                </div>
                <h2 className="mt-4 text-base font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                  Plan your next move
                </h2>
                <p className="mt-1 max-w-md text-sm leading-6 text-slate-500 dark:text-slate-400">
                  Ask what to fix first, what to write, or where to find customers. Your
                  co-founder plans from the site read and the assessment. Anything it
                  proposes needs your approval before it runs.
                </p>
                <div className="mt-5 flex flex-wrap justify-center gap-2">
                  {quickStarts.map((start) => (
                    <button
                      key={start.prompt}
                      type="button"
                      onClick={() => void send(start.prompt)}
                      disabled={busy}
                      className="max-w-full truncate rounded-full border border-slate-200 bg-white px-3 py-1.5 text-left text-xs font-medium text-slate-600 shadow-[0_1px_2px_rgba(0,0,0,0.02)] transition-colors hover:border-slate-300 hover:text-slate-900 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-slate-600 dark:hover:text-slate-100"
                    >
                      {start.label}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            {messages.map((message) => {
              const parsed = message.role === "user" ? parseUserPrompt(message.content) : null
              const toolName =
                message.action?.kind === "pending_action" ? message.action.toolName : ""

              if (message.role === "assistant") {
                return (
                  <div key={message.id} className="group flex gap-3">
                    <AssistantAvatar />
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] font-semibold text-slate-900 dark:text-slate-100">
                        Your Co-Founder
                      </p>
                      {message.content ? (
                        <div className="mt-1 max-w-none text-sm leading-6 text-slate-700 dark:text-slate-300">
                          <CofounderMarkdown>
                            {humanizeStateTokens(message.content)}
                          </CofounderMarkdown>
                        </div>
                      ) : null}
                      {message.action ? (
                        <div className="mt-2 max-w-2xl">
                          <CofounderActionCard
                            message={message}
                            onActionResolved={(resolution) =>
                              handleActionResolved(resolution, toolName)
                            }
                          />
                        </div>
                      ) : null}
                      <p className="mt-1.5 text-[11px] text-slate-400 opacity-0 transition-opacity group-hover:opacity-100 dark:text-slate-500">
                        {messageMetadata}
                      </p>
                    </div>
                  </div>
                )
              }

              return (
                <div key={message.id} className="flex justify-end">
                  <div className="flex max-w-[85%] min-w-0 flex-col items-end">
                    {parsed?.context ? (
                      <div className="mb-1.5">
                        <PromptContextChip context={parsed.context} />
                      </div>
                    ) : null}
                    <div className="rounded-2xl rounded-br-sm bg-slate-100 px-3.5 py-2.5 text-left text-sm text-slate-900 dark:bg-slate-800 dark:text-slate-100">
                      <CofounderMarkdown>{parsed?.text ?? message.content}</CofounderMarkdown>
                    </div>
                  </div>
                </div>
              )
            })}

            {busy ? (
              <div className="flex gap-3">
                <AssistantAvatar />
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline gap-2">
                    <p className="text-[11px] font-semibold text-slate-900 dark:text-slate-100">
                      Your Co-Founder
                    </p>
                    <span className="text-[10px] text-slate-400 dark:text-slate-500">
                      {stepLabel ? `${stepLabel}…` : "Thinking…"}
                    </span>
                  </div>
                  <div className="mt-1 max-w-none text-sm leading-6 text-slate-700 dark:text-slate-300">
                    {streamingText ? (
                      <CofounderMarkdown>{humanizeStateTokens(streamingText)}</CofounderMarkdown>
                    ) : (
                      <span className="flex items-center gap-1 py-1" aria-label="Thinking">
                        <span className="size-1.5 animate-bounce rounded-full bg-slate-400 [animation-delay:-0.3s]" />
                        <span className="size-1.5 animate-bounce rounded-full bg-slate-400 [animation-delay:-0.15s]" />
                        <span className="size-1.5 animate-bounce rounded-full bg-slate-400" />
                      </span>
                    )}
                  </div>
                </div>
              </div>
            ) : null}

            {stoppedText ? (
              <div className="flex gap-3">
                <AssistantAvatar />
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-semibold text-slate-900 dark:text-slate-100">
                    Your Co-Founder
                  </p>
                  <div className="mt-1 max-w-none text-sm leading-6 text-slate-700 dark:text-slate-300">
                    <CofounderMarkdown>{humanizeStateTokens(stoppedText)}</CofounderMarkdown>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-400 dark:text-slate-500">
                    Stopped. You keep what was written.
                  </p>
                </div>
              </div>
            ) : null}

            {failed ? (
              <div className="flex justify-end">
                <div className="flex max-w-[85%] min-w-0 flex-col items-end">
                  <div className="rounded-2xl rounded-br-sm border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-left text-sm text-rose-900 dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-200">
                    <p className="whitespace-pre-wrap break-words">{failed}</p>
                  </div>
                  <div className="mt-1 flex items-center gap-2 text-[11px] text-rose-600 dark:text-rose-400">
                    <span>That didn&apos;t send.</span>
                    <button
                      type="button"
                      onClick={() => void send(failed)}
                      disabled={busy}
                      className="font-medium underline underline-offset-2 transition-colors hover:text-rose-800 disabled:opacity-50 dark:hover:text-rose-200"
                    >
                      Retry
                    </button>
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        </div>

        <div className="sticky bottom-0 shrink-0 border-t border-slate-200/80 bg-white/95 px-4 py-3 backdrop-blur dark:border-slate-800 dark:bg-slate-950/95 sm:px-6">
          <div className="mx-auto w-full max-w-3xl">
            {notice ? (
              <div
                role="status"
                className="mb-2 flex items-start justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800 dark:border-emerald-900/40 dark:bg-emerald-950/30 dark:text-emerald-200"
              >
                <p className="min-w-0 break-words">
                  {notice.text}{" "}
                  {notice.href ? (
                    <Link
                      href={notice.href}
                      className="font-medium text-emerald-900 underline underline-offset-2 hover:text-emerald-950 dark:text-emerald-100 dark:hover:text-white"
                    >
                      {notice.label}
                    </Link>
                  ) : null}
                </p>
                <button
                  type="button"
                  onClick={() => setNotice(null)}
                  aria-label="Dismiss"
                  className="shrink-0 rounded p-0.5 text-emerald-700 transition-colors hover:text-emerald-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300 dark:text-emerald-300 dark:hover:text-emerald-100"
                >
                  <X className="size-3.5" aria-hidden />
                </button>
              </div>
            ) : null}

            {error ? (
              <p
                role="alert"
                className="mb-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-200"
              >
                {error}
              </p>
            ) : null}

            <div className="rounded-xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-colors focus-within:border-slate-400 focus-within:ring-2 focus-within:ring-slate-100 dark:border-slate-800 dark:bg-slate-950 dark:focus-within:border-slate-600 dark:focus-within:ring-slate-800">
              <Textarea
                ref={composerRef}
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (
                    event.key === "Enter" &&
                    !event.shiftKey &&
                    !event.nativeEvent.isComposing
                  ) {
                    event.preventDefault()
                    void send()
                  }
                }}
                rows={2}
                aria-label="Message your co-founder"
                placeholder="Ask your co-founder what to do next…"
                className="max-h-40 min-h-[44px] resize-none overflow-y-auto border-0 bg-transparent px-3.5 pt-3 pb-1 text-sm shadow-none focus-visible:border-0 focus-visible:ring-0 dark:bg-transparent"
              />
              <div className="flex items-center justify-between gap-2 px-2.5 pb-2">
                <div className="flex min-w-0 items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                  <Link
                    href={settingsHref}
                    className="min-w-0 truncate font-medium text-slate-700 hover:text-slate-900 dark:text-slate-300 dark:hover:text-slate-100"
                  >
                    {engineName}
                  </Link>
                  <span className="text-slate-300 dark:text-slate-600">·</span>
                  <span className="min-w-0 truncate">
                    {creditsPerMessage === 0
                      ? "free"
                      : `${formatNumber(creditsPerMessage)} credits per message`}
                  </span>
                  {draft.length > WARN_AT ? (
                    <span
                      className={cn(
                        "shrink-0",
                        draft.length > MAX_MESSAGE
                          ? "text-rose-600 dark:text-rose-400"
                          : "text-amber-600 dark:text-amber-400",
                      )}
                    >
                      {formatNumber(draft.length)}/8,000
                    </span>
                  ) : null}
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  {busy ? (
                    <Button type="button" size="sm" variant="outline" onClick={stop}>
                      <Square className="size-3" aria-hidden />
                      Stop
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => void send()}
                      disabled={draft.trim().length === 0 || draft.length > MAX_MESSAGE}
                    >
                      <ArrowUp className="size-3.5" aria-hidden />
                      Send
                    </Button>
                  )}
                </div>
              </div>
            </div>
            <p className="mt-1.5 hidden text-[11px] text-slate-400 dark:text-slate-500 sm:block">
              Enter to send · Shift+Enter for a new line
            </p>
          </div>
        </div>
      </section>

      <aside
        className="min-w-0 border-t border-slate-200/80 bg-slate-50/50 dark:border-slate-800 dark:bg-slate-950/40 lg:min-h-0 lg:overflow-y-auto lg:border-t-0 lg:border-l"
        aria-label="Plan context"
      >
        <div className="border-b border-slate-200/80 px-4 py-4 dark:border-slate-800">
          <div className="flex items-center justify-between">
            <h2 className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400 dark:text-slate-500">
              Context
            </h2>
            <span className="text-[10px] text-slate-400 dark:text-slate-500">
              What the co-founder sees
            </span>
          </div>
          <div className="mt-3 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span
                    className={cn("size-1.5 shrink-0 rounded-full", assessmentDotClass)}
                    aria-hidden
                  />
                  <p className="text-xs font-medium text-slate-900 dark:text-slate-100">
                    Assessment
                  </p>
                </div>
                <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
                  {context.assessmentStatus}
                </p>
              </div>
              <Link
                href={context.assessmentHref}
                title={context.assessmentActionLabel}
                aria-label={context.assessmentActionLabel}
                className="inline-flex size-7 shrink-0 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-200/60 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <RefreshCw className="size-3.5" aria-hidden />
              </Link>
            </div>

            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span
                    className={cn("size-1.5 shrink-0 rounded-full", seoDotClass)}
                    aria-hidden
                  />
                  <p className="text-xs font-medium text-slate-900 dark:text-slate-100">
                    SEO audit
                  </p>
                </div>
                <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
                  {context.seoStatus}
                </p>
              </div>
              <Link
                href={context.seoHref}
                className="inline-flex shrink-0 items-center gap-0.5 text-[11px] font-medium text-slate-500 transition-colors hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
              >
                {context.seoActionLabel}
                <ArrowUpRight className="size-3" aria-hidden />
              </Link>
            </div>
          </div>
        </div>

        <div className="px-4 py-4">
          <div className="flex items-center justify-between">
            <h2 className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400 dark:text-slate-500">
              Starting points
            </h2>
            {priorities.length > 4 ? (
              <Link
                href={allPrioritiesHref}
                className="inline-flex items-center gap-0.5 text-[11px] font-medium text-slate-500 transition-colors hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
              >
                View all
                <ArrowUpRight className="size-3" aria-hidden />
              </Link>
            ) : null}
          </div>
          <p className="mt-1 text-[11px] leading-4 text-slate-500 dark:text-slate-400">
            From your site assessment. Turn one into a plan.
          </p>
          {priorities.length > 0 ? (
            <ul className="mt-2">
              {priorities.slice(0, 4).map((priority, index) => (
                <li
                  key={`${priority.title}-${priority.priority}-${index}`}
                  className="group border-b border-slate-200/70 last:border-0 dark:border-slate-800"
                >
                  <div className="flex items-start gap-2 rounded-lg px-1 py-2.5 transition-colors hover:bg-white dark:hover:bg-slate-900">
                    <span
                      className={cn(
                        "mt-1.5 size-1.5 shrink-0 rounded-full",
                        priority.priority === "immediate"
                          ? "bg-amber-500"
                          : "bg-slate-300 dark:bg-slate-600",
                      )}
                      aria-hidden
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <span
                          className={cn(
                            "shrink-0 rounded px-1 py-0.5 text-[9px] font-semibold uppercase tracking-[0.08em]",
                            priority.priority === "immediate"
                              ? "bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300"
                              : "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400",
                          )}
                        >
                          {HORIZON_LABEL[priority.priority]}
                        </span>
                        <p className="truncate text-xs font-medium text-slate-900 dark:text-slate-100">
                          {priority.title}
                        </p>
                      </div>
                      <p className="mt-0.5 line-clamp-2 text-[11px] leading-4 text-slate-500 dark:text-slate-400">
                        {priority.whyItMatters || priority.explanation}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => planPriority(priority)}
                      disabled={busy}
                      className="mt-0.5 inline-flex shrink-0 items-center gap-0.5 rounded-md px-1.5 py-1 text-[11px] font-medium text-slate-400 opacity-100 transition-all hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-300 disabled:opacity-40 dark:hover:bg-slate-800 dark:hover:text-slate-100 lg:opacity-0 lg:group-hover:opacity-100 lg:group-focus-within:opacity-100"
                    >
                      Plan this
                      <ArrowRight className="size-3" aria-hidden />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 rounded-lg border border-dashed border-slate-200 px-3 py-4 text-center text-[11px] text-slate-500 dark:border-slate-700 dark:text-slate-400">
              No priorities yet. Run the site assessment to get your first moves.
            </p>
          )}
        </div>
      </aside>
    </div>
  )
}
