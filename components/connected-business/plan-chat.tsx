"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect, useRef, useState } from "react"
import {
  ArrowUp,
  ListChecks,
  MessagesSquare,
  Sparkles,
  Square,
  X,
} from "lucide-react"

import { CofounderActionCard } from "@/components/cofounder/action-cards"
import { CofounderMarkdown } from "@/components/cofounder/markdown"
import { PromptContextChip } from "@/components/cofounder/prompt-context"
import { Chip, SectionCard } from "@/components/connected-business/page-ui"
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
  engineName,
  creditsPerMessage,
  settingsHref,
  allPrioritiesHref,
}: {
  businessId: string
  initialConversationId: string | null
  initialMessages: CofounderConversationMessage[]
  priorities: PlanPriority[]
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
    requestAnimationFrame(() => {
      composerRef.current?.focus()
      composerRef.current?.scrollIntoView({ block: "center", behavior: "smooth" })
    })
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

  return (
    <>
      {priorities.length > 0 ? (
        <SectionCard
          icon={ListChecks}
          title="Starting points"
          description="What the assessment says to work on first. Turn one into a plan, or open the screen where it lives."
          actions={
            priorities.length > 4 ? (
              <Link
                href={allPrioritiesHref}
                className="text-xs font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
              >
                View all {priorities.length}
              </Link>
            ) : undefined
          }
        >
          <ul className="flex flex-col gap-2">
            {priorities.slice(0, 4).map((priority, index) => (
              <li
                key={`${priority.title}-${priority.priority}-${index}`}
                className="rounded-2xl border border-border/70 bg-background/40 p-3"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Chip tone={priority.priority === "immediate" ? "primary" : "muted"}>
                        {HORIZON_LABEL[priority.priority]}
                      </Chip>
                      <p className="break-words text-sm font-semibold text-foreground">
                        {priority.title}
                      </p>
                    </div>
                    <p className="mt-1 break-words text-sm leading-6 text-muted-foreground">
                      {priority.whyItMatters || priority.explanation}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                      {priority.ataiSection ? <span>{priority.ataiSection}</span> : null}
                      <span>
                        {priority.executableNow
                          ? "Atai can carry this out"
                          : priority.needs
                            ? `Needs ${priority.needs}`
                            : "Yours to do, with guidance"}
                      </span>
                      {priority.href ? (
                        <Link
                          href={priority.href}
                          className="font-medium text-primary underline-offset-4 hover:underline"
                        >
                          Open details
                        </Link>
                      ) : null}
                    </div>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="shrink-0"
                    disabled={busy}
                    onClick={() => planPriority(priority)}
                  >
                    Plan this
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </SectionCard>
      ) : null}

      <SectionCard
        icon={MessagesSquare}
        title="Plan with your co-founder"
        description="It reads the site you connected, never your code. Anything it proposes needs your approval before it runs."
      >
        <div className="flex flex-col gap-3">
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
            className="flex flex-col gap-3 overflow-y-auto pr-1 md:max-h-[calc(100dvh-26rem)] md:min-h-[18rem]"
          >
            {messages.length === 0 && !busy ? (
              <div className="flex flex-col gap-3 rounded-2xl border border-dashed border-border bg-muted/20 p-4">
                <p className="flex items-center gap-2 text-sm font-medium">
                  <Sparkles className="size-4 text-primary" aria-hidden />
                  Ask what to fix first, what to write, or where to find customers.
                </p>
                <div className="flex flex-wrap gap-2">
                  {OPENERS.map((opener) => (
                    <button
                      key={opener}
                      type="button"
                      onClick={() => void send(opener)}
                      disabled={busy}
                      className="rounded-full border border-border bg-background px-3 py-1.5 text-left text-xs text-muted-foreground transition-colors hover:border-primary/30 hover:text-foreground disabled:opacity-50"
                    >
                      {opener}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            {messages.map((message) => {
              const parsed = message.role === "user" ? parseUserPrompt(message.content) : null
              const toolName =
                message.action?.kind === "pending_action" ? message.action.toolName : ""

              return (
                <div
                  key={message.id}
                  className={cn(
                    "flex flex-col gap-1.5",
                    message.role === "user" ? "items-end" : "items-start",
                  )}
                >
                  {message.action ? (
                    <div className="w-full max-w-[95%]">
                      <CofounderActionCard
                        message={message}
                        onActionResolved={(resolution) =>
                          handleActionResolved(resolution, toolName)
                        }
                      />
                    </div>
                  ) : message.role === "assistant" ? (
                    <div className="w-full min-w-0">
                      <p className="mb-1 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                        <Sparkles className="size-3 text-primary" aria-hidden />
                        Your co-founder
                      </p>
                      <div className="rounded-2xl bg-muted/40 px-3 py-2">
                        <CofounderMarkdown>{message.content}</CofounderMarkdown>
                      </div>
                    </div>
                  ) : (
                    <div className="flex max-w-[88%] min-w-0 flex-col items-end gap-1.5 text-right">
                      <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground/70">
                        You
                      </p>
                      {parsed?.context ? <PromptContextChip context={parsed.context} /> : null}
                      <div className="rounded-2xl bg-primary/10 px-3 py-2 text-left">
                        <CofounderMarkdown variant="user">
                          {parsed?.text ?? message.content}
                        </CofounderMarkdown>
                      </div>
                    </div>
                  )}
                </div>
              )
            })}

            {busy ? (
              <div className="w-full min-w-0">
                <p className="mb-1 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                  <Sparkles className="size-3 text-primary" aria-hidden />
                  Your co-founder
                </p>
                <div className="rounded-2xl bg-muted/40 px-3 py-2">
                  {streamingText ? (
                    <CofounderMarkdown>{streamingText}</CofounderMarkdown>
                  ) : (
                    <span className="flex items-center gap-1 py-1" aria-label="Thinking">
                      <span className="size-1.5 animate-bounce rounded-full bg-muted-foreground/60 [animation-delay:-0.3s]" />
                      <span className="size-1.5 animate-bounce rounded-full bg-muted-foreground/60 [animation-delay:-0.15s]" />
                      <span className="size-1.5 animate-bounce rounded-full bg-muted-foreground/60" />
                    </span>
                  )}
                </div>
                {stepLabel ? (
                  <p className="mt-1 text-[11px] text-muted-foreground">{stepLabel}…</p>
                ) : null}
              </div>
            ) : null}

            {stoppedText ? (
              <div className="w-full min-w-0">
                <p className="mb-1 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                  <Sparkles className="size-3 text-primary" aria-hidden />
                  Your co-founder
                </p>
                <div className="rounded-2xl bg-muted/40 px-3 py-2">
                  <CofounderMarkdown>{stoppedText}</CofounderMarkdown>
                </div>
                <p className="mt-1 text-[11px] text-muted-foreground">Stopped.</p>
              </div>
            ) : null}

            {failed ? (
              <div className="flex flex-col items-end gap-1.5">
                <div className="max-w-[88%] rounded-2xl border border-destructive/30 bg-destructive/5 px-3 py-2">
                  <p className="whitespace-pre-wrap break-words text-left text-sm">{failed}</p>
                </div>
                <div className="flex items-center gap-2 text-[11px] text-destructive">
                  <span>That didn&apos;t send.</span>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() => void send(failed)}
                  >
                    Retry
                  </Button>
                </div>
              </div>
            ) : null}
          </div>

          {notice ? (
            <div
              role="status"
              className="flex items-start justify-between gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/5 px-3 py-2 text-xs"
            >
              <p className="min-w-0 break-words">
                {notice.text}{" "}
                {notice.href ? (
                  <Link
                    href={notice.href}
                    className="font-medium text-primary underline-offset-4 hover:underline"
                  >
                    {notice.label}
                  </Link>
                ) : null}
              </p>
              <button
                type="button"
                onClick={() => setNotice(null)}
                aria-label="Dismiss"
                className="shrink-0 rounded p-0.5 text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
              >
                <X className="size-3.5" aria-hidden />
              </button>
            </div>
          ) : null}

          {error ? (
            <p
              role="alert"
              className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
            >
              {error}
            </p>
          ) : null}

          <div className="border-t border-border/70 pt-3">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
              <Textarea
                ref={composerRef}
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey) {
                    event.preventDefault()
                    void send()
                  }
                }}
                rows={2}
                aria-label="Message your co-founder"
                placeholder="What should we work on next?"
                className="min-h-[3rem] resize-y"
              />
              <div className="flex shrink-0 items-center gap-2">
                {busy ? (
                  <Button type="button" variant="outline" onClick={stop}>
                    <Square className="mr-2 size-3.5" aria-hidden />
                    Stop
                  </Button>
                ) : (
                  <Button
                    type="button"
                    onClick={() => void send()}
                    disabled={draft.trim().length === 0 || draft.length > MAX_MESSAGE}
                  >
                    <ArrowUp className="mr-2 size-4" aria-hidden />
                    Send
                  </Button>
                )}
              </div>
            </div>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
              <p>
                <Link
                  href={settingsHref}
                  className="font-medium text-foreground underline-offset-4 hover:underline"
                >
                  {engineName}
                </Link>
                {" · "}
                {creditsPerMessage === 0
                  ? "free"
                  : `${formatNumber(creditsPerMessage)} credits per message`}
              </p>
              <p className="flex flex-wrap items-center gap-2">
                {draft.length > WARN_AT ? (
                  <span
                    className={cn(
                      draft.length > MAX_MESSAGE ? "text-destructive" : "text-amber-600",
                    )}
                  >
                    {formatNumber(draft.length)} / 8,000 characters
                  </span>
                ) : null}
                <span>Enter to send · Shift+Enter for a new line</span>
              </p>
            </div>
          </div>
        </div>
      </SectionCard>
    </>
  )
}
