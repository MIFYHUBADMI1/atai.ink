"use client"

import Link from "next/link"
import { Bot, Copy, History, Plus, Settings2, Sparkles, Square, X } from "lucide-react"
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react"
import { toast } from "sonner"

import { AssistantHistoryDialog } from "@/components/connected-business/assistant-history-dialog"
import { useAssistantConversations } from "@/components/connected-business/use-assistant-conversations"
import { CofounderMarkdown } from "@/components/cofounder/markdown"
import { CofounderWorklog } from "@/components/cofounder/cofounder-worklog"
import { Button, buttonVariants } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { Textarea } from "@/components/ui/textarea"
import type { ProductSummary } from "@/lib/analytics/product/summary"
import {
  ANALYTICS_CHAT_CREDITS,
  ANALYTICS_TEAM_ACTION_EVENT,
  analyticsBriefUrl,
  parseAnalyticsTeamActions,
  analyticsStarterQuestions,
  analyticsTeamSnapshotLabel,
  buildAnalyticsTeamWorklogSteps,
  compactChatHistory,
  type AnalyticsStarterQuestion,
  type AnalyticsTeamAction,
  type AnalyticsWorklogStep,
} from "@/lib/analytics/product/team-chat"

export interface AnalyticsTeamMessage {
  id: string
  role: "user" | "assistant"
  content: string
}

export interface AnalyticsTeamPanelViewProps {
  hostname?: string | null
  /** Founder-edited team name and role, when the business has them. */
  teamName?: string
  teamRole?: string
  /** Where to customise this team. Hidden when the caller has no settings page. */
  settingsHref?: string
  windowDays: number
  messages: AnalyticsTeamMessage[]
  draft: string
  sending: boolean
  error: string | null
  starters: AnalyticsStarterQuestion[]
  worklogSteps: AnalyticsWorklogStep[]
  /** Business-addressed download for the same snapshot the panel quotes. */
  briefHref: string
  onDraft: (value: string) => void
  onSend: () => void
  onStop: () => void
  onNewChat: () => void
  /** Saved chats for this assistant — the count is shown on the History button. */
  historyCount: number
  onOpenHistory: () => void
  onStarter: (question: string) => void
  onClose: () => void
}

const WORKLOG_LABELS = {
  active: "The Analytics Team is reading the window",
  slow: "Still reading — the window is large",
  done: "Grounded in your telemetry",
  idle: "Ask a follow-up any time",
} as const

/**
 * Memoised so a streaming token re-renders only the reply being written —
 * re-parsing the whole transcript's markdown on every token was the cost.
 */
const ChatMessageRow = memo(function ChatMessageRow({
  message,
  teamName,
  copied,
  sending,
  worklogSteps,
  onCopy,
}: {
  message: AnalyticsTeamMessage
  teamName: string
  copied: boolean
  sending: boolean
  worklogSteps: AnalyticsWorklogStep[]
  onCopy: (id: string, content: string) => void
}) {
  if (message.role === "user") {
    return (
      <div className="flex justify-end">
        <div className="max-w-[88%] min-w-0 break-words rounded-2xl rounded-br-sm bg-primary px-3 py-2 text-sm leading-6 text-primary-foreground">
          {message.content}
        </div>
      </div>
    )
  }

  return (
    <div className="w-full min-w-0">
      <div className="mb-1 flex items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
          <Bot className="size-3 text-violet-500" aria-hidden />
          {teamName}
        </p>
        {message.content ? (
          <button
            type="button"
            onClick={() => onCopy(message.id, message.content)}
            className="inline-flex items-center gap-1 text-[11px] text-muted-foreground transition-colors hover:text-foreground"
            aria-label="Copy reply"
          >
            <Copy className="size-3" aria-hidden />
            {copied ? "Copied" : "Copy"}
          </button>
        ) : null}
      </div>
      {message.content ? (
        <CofounderMarkdown>{message.content}</CofounderMarkdown>
      ) : (
        <CofounderWorklog steps={worklogSteps} active={sending} labels={WORKLOG_LABELS} />
      )}
    </div>
  )
})

/** The drawer body, kept presentational so its copy and chips are testable. */
export function AnalyticsTeamPanelView(props: AnalyticsTeamPanelViewProps) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const askLabel = props.teamName ? `Ask ${props.teamName}` : "Ask the Analytics Team"

  useEffect(() => {
    const node = scrollRef.current
    if (!node) return
    // Follow the stream only while the founder is at the bottom — smooth
    // scrolling on every token while they read history fights their scroll.
    const distance = node.scrollHeight - node.scrollTop - node.clientHeight
    if (distance > 160) return
    node.scrollTo({ top: node.scrollHeight, behavior: "smooth" })
  }, [props.messages, props.sending])

  // Clearing the draft (send, or a restored message after a failure) must
  // shrink the composer back to one line.
  useEffect(() => {
    const el = textareaRef.current
    if (!el) return
    el.style.height = "auto"
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`
  }, [props.draft])

  const copy = useCallback(async (id: string, content: string) => {
    try {
      await navigator.clipboard.writeText(content)
      setCopiedId(id)
      window.setTimeout(() => setCopiedId(null), 1500)
    } catch {
      toast.error("The reply could not be copied.")
    }
  }, [])

  return (
    <div className="flex h-full w-full min-w-0 flex-col">
      <div className="flex min-w-0 items-center justify-between gap-3 border-b border-border px-4 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-violet-500/10 text-violet-600 ring-1 ring-violet-500/20 dark:text-violet-300">
            <Bot className="size-4" aria-hidden />
          </span>
          <div className="min-w-0">
            <h2 className="truncate text-sm font-semibold">{props.teamName ?? "Analytics Team"}</h2>
            <p className="truncate text-xs text-muted-foreground">
              {props.teamRole ? `${props.teamRole} · ` : ""}
              {analyticsTeamSnapshotLabel(props.hostname, props.windowDays)}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {props.settingsHref ? (
            <Link
              href={props.settingsHref}
              aria-label="Customise this team"
              className={`${buttonVariants({ variant: "ghost", size: "sm" })} h-7 px-2 text-xs`}
            >
              <Settings2 className="mr-1 size-3.5" aria-hidden />
              <span className="hidden sm:inline">Customise</span>
            </Link>
          ) : null}
          <Button
            variant="ghost"
            size="sm"
            onClick={props.onOpenHistory}
            className="h-7 px-2 text-xs"
            aria-label="Chat history"
          >
            <History className="mr-1 size-3.5" aria-hidden />
            <span className="hidden sm:inline">History</span>
            {props.historyCount > 0 ? (
              <span className="ml-1 rounded-full bg-muted px-1.5 text-[10px] font-semibold text-muted-foreground">
                {props.historyCount}
              </span>
            ) : null}
          </Button>
          <Button variant="ghost" size="sm" onClick={props.onNewChat} className="h-7 px-2 text-xs">
            <Plus className="mr-1 size-3.5" aria-hidden />
            New chat
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={props.onClose}
            aria-label={`Close ${props.teamName ?? "Analytics Team"}`}
          >
            <X className="size-4" aria-hidden />
          </Button>
        </div>
      </div>

      <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto">
        <div className="flex flex-col gap-4 px-4 py-4">
          {props.messages.length === 0 ? (
            <div className="flex flex-col gap-3">
              <div>
                <p className="text-sm font-medium">Ask about this window</p>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">
                  I read the same snapshot as the fix brief: pages, clicks, exits and sources. Every answer is grounded
                  in live telemetry and never includes visitor identifiers.
                </p>
              </div>
              <div className="flex flex-col gap-2">
                {props.starters.map((starter) => (
                  <button
                    key={starter.id}
                    type="button"
                    onClick={() => props.onStarter(starter.question)}
                    className="rounded-lg border border-border/80 bg-background/40 px-3 py-2 text-left text-xs leading-5 text-foreground/90 transition-colors hover:border-violet-500/40 hover:bg-violet-500/5"
                  >
                    {starter.question}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            props.messages.map((message) => (
              <ChatMessageRow
                key={message.id}
                message={message}
                teamName={props.teamName ?? "Analytics Team"}
                copied={copiedId === message.id}
                sending={props.sending}
                worklogSteps={props.worklogSteps}
                onCopy={copy}
              />
            ))
          )}

          {props.error ? (
            <div className="rounded-xl border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs leading-5 text-destructive">
              {props.error}{" "}
              <a href="/settings/billing" className="font-medium underline underline-offset-2">
                Top up credits
              </a>
            </div>
          ) : null}
        </div>
      </div>

      <div className="border-t border-border px-3 py-3">
        <div className="flex items-end gap-2 rounded-2xl border border-border bg-background px-3 py-2 transition-[border-color,box-shadow] duration-200 focus-within:border-violet-500/50">
          <Textarea
            ref={textareaRef}
            value={props.draft}
            onChange={(event) => props.onDraft(event.target.value)}
            onInput={(event) => {
              const el = event.currentTarget
              el.style.height = "auto"
              el.style.height = `${Math.min(el.scrollHeight, 140)}px`
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault()
                props.onSend()
              }
            }}
            placeholder={`${askLabel}…`}
            aria-label={askLabel}
            rows={1}
            className="max-h-36 min-h-6 flex-1 resize-none border-0 p-0 text-sm shadow-none focus-visible:ring-0 dark:bg-transparent"
          />
          {props.sending ? (
            <Button type="button" size="icon-sm" variant="outline" onClick={props.onStop} aria-label="Stop reply">
              <Square className="size-3.5" aria-hidden />
            </Button>
          ) : (
            <Button
              type="button"
              size="icon-sm"
              onClick={props.onSend}
              disabled={props.draft.trim().length === 0}
              aria-label="Send message"
            >
              <Sparkles className="size-4" aria-hidden />
            </Button>
          )}
        </div>
        <div className="mt-1.5 flex items-center justify-between gap-3 px-1 text-[11px] text-muted-foreground">
          <p>
            {ANALYTICS_CHAT_CREDITS} credits / message · Grounded in live data
          </p>
          <a
            href={props.briefHref}
            download
            className="shrink-0 font-medium text-foreground/80 underline-offset-2 hover:text-foreground hover:underline"
          >
            Download fix brief
          </a>
        </div>
      </div>
    </div>
  )
}

/**
 * The trigger and its drawer. The panel talks to the business-addressed chat
 * route, so the anchor project id never reaches the browser.
 */
const MAX_ATTEMPTS = 3

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms))
}

export function AnalyticsTeamChat({
  businessId,
  hostname,
  summary,
  team,
  settingsHref,
}: {
  businessId: string
  hostname?: string | null
  summary: ProductSummary
  team?: { name: string; role: string } | null
  settingsHref?: string
}) {
  const teamName = team?.name ?? "Analytics Team"
  const [open, setOpen] = useState(false)
  const [messages, setMessages] = useState<AnalyticsTeamMessage[]>([])
  const [conversationId, setConversationId] = useState<string | null>(null)
  const [historyOpen, setHistoryOpen] = useState(false)
  const savedChats = useAssistantConversations({ businessId, kind: "analytics_team" })
  /** Restore the last transcript once per mount; reopening keeps the screen. */
  const restored = useRef(false)
  const [draft, setDraft] = useState("")
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [worklogQuestion, setWorklogQuestion] = useState("")
  const controller = useRef<AbortController | null>(null)
  /** Set when the founder presses Stop or closes the drawer, so an aborted
   * request is not mistaken for a timeout worth retrying. */
  const stopped = useRef(false)
  /** Text received for the attempt in flight, so a Stop keeps what arrived. */
  const streamed = useRef("")
  const starters = useMemo(() => analyticsStarterQuestions(summary), [summary])
  const worklogSteps = useMemo(
    () =>
      buildAnalyticsTeamWorklogSteps({
        message: worklogQuestion,
        windowDays: summary.windowDays,
        hostname,
      }),
    [worklogQuestion, summary.windowDays, hostname],
  )

  useEffect(() => () => controller.current?.abort(), [])

  useEffect(() => {
    if (!open || restored.current) return
    restored.current = true
    void (async () => {
      const conversations = await savedChats.refresh()
      const latest = conversations[0]
      if (!latest) return
      const conversation = await savedChats.load(latest.id)
      if (!conversation?.messages.length) return
      setMessages((current) =>
        current.length > 0
          ? current
          : conversation.messages.map((message) => ({ id: message.id, role: message.role, content: message.content })),
      )
      setConversationId((current) => current ?? conversation.id)
    })()
  }, [open, savedChats])

  // The co-founder hands analysis questions over with ?askAnalytics=1, so the
  // drawer is already open when the founder lands on the page.
  useEffect(() => {
    if (typeof window === "undefined") return
    if (new URLSearchParams(window.location.search).get("askAnalytics") === "1") setOpen(true)
  }, [])

  /** A reply can command the live bar: window, refresh, pause, the brief and
   * the CSV export run under the founder's own session, never a hidden path. */
  const runActions = useCallback((actions: AnalyticsTeamAction[]) => {
    if (!actions.length) return
    let leavesPanel = false
    for (const action of actions) {
      if (action.type === "copy_fix") {
        void navigator.clipboard
          ?.writeText(action.text)
          .then(() => toast.success("Snippet copied."))
          .catch(() => toast.error("The snippet could not be copied."))
        continue
      }
      window.dispatchEvent(new CustomEvent(ANALYTICS_TEAM_ACTION_EVENT, { detail: action }))
      if (action.type === "set_window" || action.type === "download_csv") leavesPanel = true
      toast.success(
        action.type === "set_window"
          ? `Switched the window to ${action.days} days.`
          : action.type === "download_csv"
            ? "Exporting the raw rows as CSV."
            : action.type === "refresh"
              ? "Refreshing the window now."
              : action.type === "pause_live"
                ? "Live checks paused."
                : action.type === "resume_live"
                  ? "Live checks resumed."
                  : "Opened the fix brief.",
      )
    }
    if (leavesPanel) setOpen(false)
  }, [])

  const send = useCallback(
    async (text: string) => {
      const message = text.trim()
      if (!message || sending) return
      const userId = `u_${Date.now()}`
      const assistantId = `a_${Date.now()}`
      // The thread, not the transcript: questions carry the context and old
      // replies are trimmed, because the snapshot is re-read every turn.
      const history = compactChatHistory(messages.map((item) => ({ role: item.role, content: item.content })))

      stopped.current = false
      streamed.current = ""
      setMessages((prev) => [
        ...prev,
        { id: userId, role: "user", content: message },
        { id: assistantId, role: "assistant", content: "" },
      ])
      setWorklogQuestion(message)
      setDraft("")
      setSending(true)
      setError(null)

      const dropAssistant = () => setMessages((prev) => prev.filter((item) => item.id !== assistantId))

      try {
        for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
          if (stopped.current) return
          // One controller per attempt: a watchdog abort must not poison the
          // next attempt's signal.
          const attemptController = new AbortController()
          controller.current = attemptController
          const watchdog = window.setTimeout(() => attemptController.abort(), 90_000)

          try {
            // A retry is a new attempt, so it carries its own message id: the
            // ledger keys on it, and reusing a refunded key would be deduped
            // as already processed instead of charging again.
            const messageId = `m_${Date.now()}_${attempt}_${Math.random().toString(36).slice(2, 10)}`
            const response = await fetch(`/api/businesses/${businessId}/analytics/chat`, {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({
                messageId,
                message,
                windowDays: summary.windowDays,
                ...(conversationId ? { conversationId } : {}),
                history,
              }),
              signal: attemptController.signal,
            })

            if (!response.ok) {
              const body = (await response.json().catch(() => null)) as
                | { error?: { message?: string; meta?: { available?: number } } }
                | null
              if (response.status === 402) {
                setMessages((prev) => prev.filter((item) => item.id !== assistantId && item.id !== userId))
                setError(
                  `This needs ${ANALYTICS_CHAT_CREDITS} credits and you have ${body?.error?.meta?.available ?? 0}. ${body?.error?.message ?? ""}`.trim(),
                )
                setDraft(message)
                return
              }
              const retryable = response.status >= 500 || response.status === 429
              if (retryable && attempt < MAX_ATTEMPTS) {
                setError(`Connection hiccup — retrying (${attempt + 1}/${MAX_ATTEMPTS})…`)
                await wait(600 * attempt)
                continue
              }
              throw new Error(
                body?.error?.message ?? `${teamName} could not answer (${response.status}).`,
              )
            }

            const returnedId = response.headers.get("x-assistant-conversation-id")
            if (returnedId) setConversationId(returnedId)
            const reader = response.body?.getReader()
            const decoder = new TextDecoder()
            let reply = ""
            // Repaint at most ~16 times a second: every token re-parses the
            // markdown of the growing reply, which is pure overhead.
            let lastPaint = 0
            const paint = () => {
              const now = Date.now()
              if (now - lastPaint < 60) return
              lastPaint = now
              setMessages((prev) =>
                prev.map((item) =>
                  item.id === assistantId ? { ...item, content: parseAnalyticsTeamActions(reply).text } : item,
                ),
              )
            }
            if (reader) {
              for (;;) {
                const { done, value } = await reader.read()
                if (done) break
                reply += decoder.decode(value, { stream: true })
                streamed.current = reply
                paint()
              }
            } else {
              reply = await response.text()
            }

            if (!reply.trim()) {
              if (attempt < MAX_ATTEMPTS) {
                setError(`Empty reply — retrying (${attempt + 1}/${MAX_ATTEMPTS})…`)
                await wait(600 * attempt)
                continue
              }
              throw new Error(`${teamName} returned an empty reply. You were not charged.`)
            }

            const parsed = parseAnalyticsTeamActions(reply)
            setMessages((prev) => prev.map((item) => (item.id === assistantId ? { ...item, content: parsed.text } : item)))
            setError(null)
            // The server saves the turn when the stream ends; a beat later the
            // list has the new message count without a second read.
            window.setTimeout(() => void savedChats.refresh(), 600)
            runActions(parsed.actions)
            return
          } catch (e) {
            if (stopped.current) {
              // Stopping after text arrived keeps the partial reply (it was
              // paid for); stopping before any text leaves nothing behind.
              if (!streamed.current.trim()) dropAssistant()
              return
            }
            if (attemptController.signal.aborted) {
              if (attempt < MAX_ATTEMPTS) {
                setError(`Timed out — retrying (${attempt + 1}/${MAX_ATTEMPTS})…`)
                await wait(600 * attempt)
                continue
              }
              throw new Error("The reply timed out. Try again — a failed attempt is refunded.")
            }
            if (attempt < MAX_ATTEMPTS) {
              setError(`Retrying (${attempt + 1}/${MAX_ATTEMPTS})…`)
              await wait(600 * attempt)
              continue
            }
            throw e
          } finally {
            window.clearTimeout(watchdog)
          }
        }
      } catch (e) {
        dropAssistant()
        setDraft(message)
        setError(e instanceof Error ? e.message : `${teamName} could not answer. Try again.`)
      } finally {
        setSending(false)
        controller.current = null
      }
    },
    [businessId, messages, sending, summary.windowDays, runActions, conversationId, savedChats, teamName],
  )

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="group relative inline-flex h-8 items-center gap-1.5 overflow-hidden rounded-full border border-violet-500/25 bg-gradient-to-r from-violet-500/10 via-background to-sky-500/10 px-3 text-xs font-semibold text-foreground shadow-sm transition-all duration-300 hover:-translate-y-px hover:border-violet-500/45 hover:shadow-[0_10px_26px_-12px] hover:shadow-violet-500/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Bot className="size-3.5 text-violet-600 dark:text-violet-300" aria-hidden />
        Ask {teamName}
      </button>

      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (!next) {
            stopped.current = true
            controller.current?.abort()
          }
          setOpen(next)
        }}
      >
        <DialogContent
          showCloseButton={false}
          className="flex h-[100dvh] max-h-[100dvh] w-full max-w-[calc(100%-0rem)] flex-col gap-0 overflow-x-hidden rounded-none p-0 sm:h-[80vh] sm:max-h-[80vh] sm:max-w-xl sm:rounded-2xl [&>*]:min-w-0"
          overlayClassName="bg-black/40 supports-backdrop-filter:backdrop-blur-sm"
        >
          <DialogTitle className="sr-only">{teamName}</DialogTitle>
          <DialogDescription className="sr-only">
            Answers grounded in this business&apos;s live analytics snapshot.
          </DialogDescription>
          <AnalyticsTeamPanelView
            hostname={hostname}
            teamName={team?.name}
            teamRole={team?.role}
            settingsHref={settingsHref}
            windowDays={summary.windowDays}
            messages={messages}
            draft={draft}
            sending={sending}
            error={error}
            starters={starters}
            worklogSteps={worklogSteps}
            briefHref={analyticsBriefUrl(businessId, summary.windowDays)}
            onDraft={setDraft}
            onSend={() => void send(draft)}
            onStop={() => {
              stopped.current = true
              controller.current?.abort()
            }}
            onNewChat={() => {
              stopped.current = true
              controller.current?.abort()
              setMessages([])
              setDraft("")
              setError(null)
              setConversationId(null)
            }}
            historyCount={savedChats.items.length}
            onOpenHistory={() => {
              setHistoryOpen(true)
              void savedChats.refresh()
            }}
            onStarter={(question) => void send(question)}
            onClose={() => setOpen(false)}
          />
        </DialogContent>
      </Dialog>
      <AssistantHistoryDialog
        open={historyOpen}
        onOpenChange={setHistoryOpen}
        assistantName={teamName}
        items={savedChats.items}
        loading={savedChats.loading}
        error={savedChats.error}
        activeId={conversationId}
        busy={sending}
        onOpenChat={(id) => {
          void (async () => {
            const conversation = await savedChats.load(id)
            if (!conversation) return
            stopped.current = true
            controller.current?.abort()
            setConversationId(conversation.id)
            setMessages(
              conversation.messages.map((message) => ({ id: message.id, role: message.role, content: message.content })),
            )
            setDraft("")
            setError(null)
            setHistoryOpen(false)
            setOpen(true)
          })()
        }}
        onNewChat={() => {
          setConversationId(null)
          setMessages([])
          setDraft("")
          setError(null)
        }}
        onRename={(id, title) => savedChats.rename(id, title)}
        onDelete={async (id) => {
          const removed = await savedChats.remove(id)
          if (removed && id === conversationId) {
            setConversationId(null)
            setMessages([])
            setDraft("")
            setError(null)
          }
          return removed
        }}
      />
    </>
  )
}
