"use client"

import Link from "next/link"
import { Bot, Copy, FileText, History, Plus, Settings2, Sparkles, Square, X } from "lucide-react"
import {
  createContext,
  memo,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react"
import { toast } from "sonner"

import { AssistantHistoryDialog } from "@/components/connected-business/assistant-history-dialog"
import { useAssistantConversations } from "@/components/connected-business/use-assistant-conversations"
import { CofounderMarkdown } from "@/components/cofounder/markdown"
import { CofounderWorklog } from "@/components/cofounder/cofounder-worklog"
import { SeoBriefDownloadButton } from "@/components/connected-business/seo-export-buttons"
import { Button, buttonVariants } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { Textarea } from "@/components/ui/textarea"
import { compactChatHistory } from "@/lib/analytics/product/team-chat"
import type { SeoBriefInput } from "@/lib/connected-business/seo-fix-brief"
import {
  SEO_SPECIALIST_ACTION_EVENT,
  SEO_SPECIALIST_CHAT_CREDITS,
  isAuditConfirmation,
  isAuditDecline,
  buildSeoSpecialistWorklogSteps,
  parseSpecialistActions,
  seoSpecialistSnapshotLabel,
  seoSpecialistStarterQuestions,
  suggestionRequestFromReply,
  type SeoSpecialistAction,
  type SeoSpecialistContext,
  type SeoSpecialistStarter,
  type SeoSpecialistWorklogStep,
} from "@/lib/connected-business/seo-specialist-chat"
import { cn } from "@/lib/utils"

export interface SeoSpecialistMessage {
  id: string
  role: "user" | "assistant"
  content: string
}

export interface SeoSpecialistPanelViewProps {
  hostname?: string | null
  /** Founder-edited team name and role, when the business has them. */
  teamName?: string
  teamRole?: string
  /** Where to customise this team. Hidden when the caller has no settings page. */
  settingsHref?: string
  score: number | null
  briefInput: SeoBriefInput
  context: SeoSpecialistContext | null
  messages: SeoSpecialistMessage[]
  draft: string
  sending: boolean
  error: string | null
  starters: SeoSpecialistStarter[]
  worklogSteps: SeoSpecialistWorklogStep[]
  applyingId: string | null
  /** A paid action waiting for the founder's confirmation, with the page's
   * real price — never a number the model invented. */
  pendingRerun: { cost: number; available: number; ready: boolean } | null
  onConfirmRerun: () => void
  onCancelRerun: () => void
  onDraft: (value: string) => void
  onSend: () => void
  onStop: () => void
  onNewChat: () => void
  /** Saved chats for this assistant — the count is shown on the History button. */
  historyCount: number
  onOpenHistory: () => void
  onStarter: (question: string) => void
  onCopyReply: (id: string, content: string) => void
  onApplyToSuggestions: (id: string, content: string) => void
  onClose: () => void
}

const WORKLOG_LABELS = {
  active: "The SEO Specialist is reading the audit",
  slow: "Still reading — the crawler data is large",
  done: "Grounded in this audit",
  idle: "Ask a follow-up any time",
} as const

const SEVERITY_TONE: Record<string, string> = {
  critical: "bg-destructive/10 text-destructive",
  high: "bg-amber-500/10 text-amber-700 dark:text-amber-400",
  medium: "bg-sky-500/10 text-sky-700 dark:text-sky-400",
  low: "bg-muted text-muted-foreground",
  info: "bg-muted text-muted-foreground",
}

function ContextCard({ context }: { context: SeoSpecialistContext }) {
  const badge = context.severity ?? context.status ?? null
  return (
    <div className="rounded-xl border border-violet-500/25 bg-violet-500/5 px-3 py-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
          Looking at · {context.kind}
          {context.path ? ` · ${context.path}` : ""}
        </p>
        {badge ? (
          <span
            className={cn(
              "rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em]",
              SEVERITY_TONE[String(badge)] ?? "bg-muted text-muted-foreground",
            )}
          >
            {badge}
          </span>
        ) : null}
      </div>
      <p className="mt-1 break-words text-sm font-medium leading-5">{context.title}</p>
      {context.evidence ? (
        <p className="mt-1 line-clamp-3 text-xs leading-5 text-muted-foreground">{context.evidence}</p>
      ) : null}
      {context.action ? (
        <p className="mt-1.5 line-clamp-2 text-xs leading-5 text-foreground/90">
          <span className="font-medium">Recommended: </span>
          {context.action}
        </p>
      ) : null}
    </div>
  )
}

const ChatMessageRow = memo(function ChatMessageRow({
  message,
  teamName,
  copied,
  applying,
  sending,
  worklogSteps,
  onCopy,
  onApply,
}: {
  message: SeoSpecialistMessage
  teamName: string
  copied: boolean
  applying: boolean
  sending: boolean
  worklogSteps: SeoSpecialistWorklogStep[]
  onCopy: (id: string, content: string) => void
  onApply: (id: string, content: string) => void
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
      <p className="mb-1 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
        <Bot className="size-3 text-violet-500" aria-hidden />
        {teamName}
      </p>
      {message.content ? (
        <>
          <CofounderMarkdown>{message.content}</CofounderMarkdown>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => onCopy(message.id, message.content)}
              className="inline-flex items-center gap-1 rounded-full border border-border/80 px-2.5 py-1 text-[10px] font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              <Copy className="size-3" aria-hidden />
              {copied ? "Copied" : "Copy fix"}
            </button>
            <button
              type="button"
              onClick={() => onApply(message.id, message.content)}
              disabled={applying}
              className="inline-flex items-center gap-1 rounded-full border border-violet-500/30 bg-violet-500/5 px-2.5 py-1 text-[10px] font-medium text-violet-700 transition-colors hover:bg-violet-500/10 disabled:opacity-60 dark:text-violet-300"
            >
              <FileText className="size-3" aria-hidden />
              {applying ? "Applying…" : "Apply to Suggestions (Stage 05)"}
            </button>
          </div>
        </>
      ) : (
        <CofounderWorklog steps={worklogSteps} active={sending} labels={WORKLOG_LABELS} />
      )}
    </div>
  )
})

/** The drawer body, kept presentational so its context card and chips are testable. */
export function SeoSpecialistPanelView(props: SeoSpecialistPanelViewProps) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const askLabel = props.teamName ? `Ask ${props.teamName}` : "Ask the SEO Specialist"

  useEffect(() => {
    const node = scrollRef.current
    if (!node) return
    const distance = node.scrollHeight - node.scrollTop - node.clientHeight
    if (distance > 160) return
    node.scrollTo({ top: node.scrollHeight, behavior: "smooth" })
  }, [props.messages, props.sending])

  useEffect(() => {
    const el = textareaRef.current
    if (!el) return
    el.style.height = "auto"
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`
  }, [props.draft])

  const copy = useCallback(
    (id: string, content: string) => {
      props.onCopyReply(id, content)
      setCopiedId(id)
      window.setTimeout(() => setCopiedId(null), 1500)
    },
    [props],
  )

  return (
    <div className="flex h-full w-full min-w-0 flex-col">
      <div className="flex min-w-0 items-center justify-between gap-3 border-b border-border px-4 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-violet-500/10 text-violet-600 ring-1 ring-violet-500/20 dark:text-violet-300">
            <Sparkles className="size-4" aria-hidden />
          </span>
          <div className="min-w-0">
            <h2 className="truncate text-sm font-semibold">Ask {props.teamName ?? "SEO Specialist"}</h2>
            <p className="truncate text-xs text-muted-foreground">
              {props.teamRole ?? "Technical SEO, crawlability, and conversion diagnostics"} for{" "}
              {props.hostname ?? "this site"}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <span className="hidden rounded-full border border-border/80 px-2 py-0.5 text-[10px] font-semibold text-muted-foreground sm:inline">
            {seoSpecialistSnapshotLabel(props.hostname, props.score)}
          </span>
          {props.settingsHref ? (
            <Link
              href={props.settingsHref}
              aria-label="Customise this team"
              className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "h-7 px-2 text-xs")}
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
            aria-label={`Close ${props.teamName ?? "SEO Specialist"}`}
          >
            <X className="size-4" aria-hidden />
          </Button>
        </div>
      </div>

      <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto">
        <div className="flex flex-col gap-4 px-4 py-4">
          {props.context ? <ContextCard context={props.context} /> : null}

          {props.messages.length === 0 ? (
            <div className="flex flex-col gap-3">
              <div>
                <p className="text-sm font-medium">{props.context ? "Ask about this item" : "Ask about this audit"}</p>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">
                  I read the same five-stage brief you can download: the crawl, the AI report, the diagnosis, the
                  opportunities and the suggestion files. Ask me to open a stage, start a Stage 05 file or copy a
                  fix — I can do it on this page for you.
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
                teamName={props.teamName ?? "SEO Specialist"}
                copied={copiedId === message.id}
                applying={props.applyingId === message.id}
                sending={props.sending}
                worklogSteps={props.worklogSteps}
                onCopy={copy}
                onApply={props.onApplyToSuggestions}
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

      {props.pendingRerun ? (
        <div className="border-t border-amber-500/30 bg-amber-500/5 px-3 py-2.5">
          <p className="text-xs font-semibold">Re-run the SEO audit?</p>
          <p className="mt-0.5 text-[11px] leading-4 text-muted-foreground">
            A fresh crawl and AI report costs{" "}
            <span className="font-medium text-foreground">{props.pendingRerun.cost} credits</span>. Balance:{" "}
            {props.pendingRerun.available}. Nothing runs and nothing is charged until you confirm — or reply
            &ldquo;confirm&rdquo;.
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              onClick={props.onConfirmRerun}
              disabled={!props.pendingRerun.ready || props.pendingRerun.available < props.pendingRerun.cost}
            >
              Confirm &amp; run ({props.pendingRerun.cost} credits)
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={props.onCancelRerun}>
              Not now
            </Button>
            {props.pendingRerun.available < props.pendingRerun.cost ? (
              <span className="text-[11px] text-destructive">
                Top up {props.pendingRerun.cost - props.pendingRerun.available} credits first ·{" "}
                <a href="/settings/billing" className="underline underline-offset-2">
                  billing
                </a>
              </span>
            ) : null}
          </div>
        </div>
      ) : null}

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
          <p>{SEO_SPECIALIST_CHAT_CREDITS} credits / message · Grounded in this audit</p>
          <div className="shrink-0">
            <SeoBriefDownloadButton input={props.briefInput} />
          </div>
        </div>
      </div>
    </div>
  )
}

/** Everything a card needs to open the specialist on its own item. */
interface SeoSpecialistApi {
  open: (context: SeoSpecialistContext | null) => void
}

const SeoSpecialistContextStore = createContext<SeoSpecialistApi | null>(null)

export function useSeoSpecialist(): SeoSpecialistApi | null {
  return useContext(SeoSpecialistContextStore)
}

/** The pill used next to Fix prompt and Expand. Renders nothing outside a provider. */
export function SeoSpecialistButton({
  context,
  className,
  label = "Ask SEO specialist",
}: {
  context: SeoSpecialistContext
  className?: string
  label?: string
}) {
  const api = useSeoSpecialist()
  if (!api) return null
  return (
    <button
      type="button"
      onClick={() => api.open(context)}
      className={cn(
        "inline-flex items-center gap-1 rounded-full border border-violet-500/30 bg-violet-500/5 px-2.5 py-1 text-[10px] font-medium text-violet-700 transition-colors hover:bg-violet-500/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:text-violet-300",
        className,
      )}
    >
      <Sparkles className="size-3" aria-hidden />
      {label}
    </button>
  )
}

const MAX_ATTEMPTS = 3

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms))
}

export function SeoSpecialistProvider({
  businessId,
  hostname,
  score,
  briefInput,
  audit,
  team,
  settingsHref,
  children,
}: {
  businessId: string
  hostname?: string | null
  score: number | null
  briefInput: SeoBriefInput
  /** The page's own price and balance for a fresh audit. */
  audit: { cost: number; available: number; ready: boolean }
  team?: { name: string; role: string } | null
  settingsHref?: string
  children: ReactNode
}) {
  const teamName = team?.name ?? "SEO Specialist"
  const [open, setOpen] = useState(false)
  const [context, setContext] = useState<SeoSpecialistContext | null>(null)
  const [messages, setMessages] = useState<SeoSpecialistMessage[]>([])
  const [conversationId, setConversationId] = useState<string | null>(null)
  const [historyOpen, setHistoryOpen] = useState(false)
  const savedChats = useAssistantConversations({ businessId, kind: "seo_specialist" })
  /** Restore the last transcript once per mount; a later open keeps what is
   * on screen, because the founder may still be reading it. */
  const restored = useRef(false)
  const [draft, setDraft] = useState("")
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [applyingId, setApplyingId] = useState<string | null>(null)
  const [pendingRerun, setPendingRerun] = useState<{ cost: number; available: number; ready: boolean } | null>(null)
  const [worklogQuestion, setWorklogQuestion] = useState("")
  const controller = useRef<AbortController | null>(null)
  const stopped = useRef(false)
  const streamed = useRef("")

  const starters = useMemo(() => seoSpecialistStarterQuestions(context), [context])
  const worklogSteps = useMemo(
    () => buildSeoSpecialistWorklogSteps({ message: worklogQuestion, hostname, context }),
    [worklogQuestion, hostname, context],
  )

  useEffect(() => () => controller.current?.abort(), [])

  /** Opening while open only switches the item: the transcript is kept, because
   * the founder is still asking about the same audit. */
  const openContext = useCallback((next: SeoSpecialistContext | null) => {
    setContext(next)
    if (next) {
      // "Ask about this issue" is a new question about a named page: start a
      // fresh chat instead of resuming a thread about another one. The old
      // chat is still in History.
      restored.current = true
      setConversationId(null)
      setMessages([])
      setDraft("")
      setError(null)
    }
    setOpen(true)
  }, [])

  const api = useMemo<SeoSpecialistApi>(() => ({ open: openContext }), [openContext])

  useEffect(() => {
    if (!open || restored.current) return
    restored.current = true
    void (async () => {
      const conversations = await savedChats.refresh()
      const latest = conversations[0]
      if (!latest) return
      const conversation = await savedChats.load(latest.id)
      if (!conversation?.messages.length) return
      // A question typed while the restore was in flight wins.
      setMessages((current) =>
        current.length > 0
          ? current
          : conversation.messages.map((message) => ({ id: message.id, role: message.role, content: message.content })),
      )
      setConversationId((current) => current ?? conversation.id)
    })()
  }, [open, savedChats])

  /** A reply can command the page: switch stage, start a Stage 05 file, copy a
   * snippet. The page performs it under the founder's own session. */
  const runActions = useCallback((actions: SeoSpecialistAction[]) => {
    if (!actions.length) return
    let leavesPanel = false
    for (const action of actions) {
      if (action.type === "propose_audit_rerun") {
        setPendingRerun({ ...audit })
        toast.message("Confirm the audit price below — nothing runs until you do.")
        continue
      }
      if (action.type === "copy_fix") {
        void navigator.clipboard
          ?.writeText(action.text)
          .then(() => toast.success("Fix copied — paste it into the code or the fix prompt."))
          .catch(() => toast.error("The fix could not be copied."))
        continue
      }
      window.dispatchEvent(new CustomEvent(SEO_SPECIALIST_ACTION_EVENT, { detail: action }))
      leavesPanel = true
      toast.success(
        action.type === "create_suggestion"
          ? "Writing the Stage 05 file — it appears under Suggestions."
          : "Opened that stage in the audit.",
      )
    }
    if (leavesPanel) setOpen(false)
  }, [audit])

  const confirmRerun = useCallback(() => {
    setPendingRerun(null)
    window.dispatchEvent(new CustomEvent(SEO_SPECIALIST_ACTION_EVENT, { detail: { type: "run_audit" } }))
    toast.success("Running the audit — charged when the crawl starts.")
    setOpen(false)
  }, [])

  const cancelRerun = useCallback(() => {
    setPendingRerun(null)
    toast.message("Nothing was run and nothing was charged.")
  }, [])

  const send = useCallback(
    async (text: string) => {
      const message = text.trim()
      if (!message || sending) return
      // A typed confirmation of a pending paid action is decided here, not by
      // the model: the founder agreed to a price that is already on screen.
      if (pendingRerun) {
        const note = (reply: string) => {
          setMessages((prev) => [
            ...prev,
            { id: `u_${Date.now()}`, role: "user", content: message },
            { id: `a_${Date.now()}_note`, role: "assistant", content: reply },
          ])
        }
        if (isAuditConfirmation(message)) {
          note(`Confirmed — running the audit now (${pendingRerun.cost} credits).`)
          setDraft("")
          confirmRerun()
          return
        }
        if (isAuditDecline(message)) {
          note("Okay — nothing was run and nothing was charged.")
          setDraft("")
          setPendingRerun(null)
          return
        }
      }
      const userId = `u_${Date.now()}`
      const assistantId = `a_${Date.now()}`
      const history = compactChatHistory(messages.map((item) => ({ role: item.role, content: item.content })))
      const activeContext = context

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
          const attemptController = new AbortController()
          controller.current = attemptController
          const watchdog = window.setTimeout(() => attemptController.abort(), 90_000)

          try {
            const messageId = `m_${Date.now()}_${attempt}_${Math.random().toString(36).slice(2, 10)}`
            const response = await fetch(`/api/businesses/${businessId}/seo-specialist/chat`, {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({
                messageId,
                message,
                ...(activeContext ? { context: activeContext } : {}),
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
                  `This needs ${SEO_SPECIALIST_CHAT_CREDITS} credits and you have ${body?.error?.meta?.available ?? 0}. ${body?.error?.message ?? ""}`.trim(),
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
              throw new Error(body?.error?.message ?? `${teamName} could not answer (${response.status}).`)
            }

            const returnedId = response.headers.get("x-assistant-conversation-id")
            if (returnedId) setConversationId(returnedId)

            const reader = response.body?.getReader()
            const decoder = new TextDecoder()
            let reply = ""
            let lastPaint = 0
            const paint = () => {
              const now = Date.now()
              if (now - lastPaint < 60) return
              lastPaint = now
              setMessages((prev) =>
                prev.map((item) =>
                  item.id === assistantId ? { ...item, content: parseSpecialistActions(reply).text } : item,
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

            const parsed = parseSpecialistActions(reply)
            setMessages((prev) => prev.map((item) => (item.id === assistantId ? { ...item, content: parsed.text } : item)))
            setError(null)
            // The server saves the turn when the stream ends; a beat later the
            // list has the new message count without a second read.
            window.setTimeout(() => void savedChats.refresh(), 600)
            runActions(parsed.actions)
            return
          } catch (e) {
            if (stopped.current) {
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
    [businessId, context, messages, sending, runActions, pendingRerun, confirmRerun, conversationId, savedChats, teamName],
  )

  const copyReply = useCallback((_id: string, content: string) => {
    void navigator.clipboard?.writeText(content).catch(() => toast.error("The reply could not be copied."))
  }, [])

  const applyToSuggestions = useCallback(
    async (id: string, content: string) => {
      if (applyingId) return
      setApplyingId(id)
      try {
        const request = suggestionRequestFromReply({ reply: content, context })
        const response = await fetch(`/api/businesses/${businessId}/seo-suggestions`, {
          method: "POST",
          headers: { "content-type": "application/json", accept: "application/json" },
          body: JSON.stringify(request),
        })
        const body = (await response.json().catch(() => null)) as { error?: { message?: string } } | null
        if (!response.ok) throw new Error(body?.error?.message ?? "The suggestion file could not be queued.")
        toast.success("Suggestion file queued — open Stage 05 to read it.")
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "The suggestion file could not be queued.")
      } finally {
        setApplyingId(null)
      }
    },
    [applyingId, businessId, context],
  )

  return (
    <SeoSpecialistContextStore.Provider value={api}>
      {children}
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
          <DialogTitle className="sr-only">Ask {teamName}</DialogTitle>
          <DialogDescription className="sr-only">
            Answers grounded in this business&apos;s five-stage SEO audit.
          </DialogDescription>
          <SeoSpecialistPanelView
            hostname={hostname}
            teamName={team?.name}
            teamRole={team?.role}
            settingsHref={settingsHref}
            score={score}
            briefInput={briefInput}
            context={context}
            messages={messages}
            draft={draft}
            sending={sending}
            error={error}
            starters={starters}
            worklogSteps={worklogSteps}
            applyingId={applyingId}
            pendingRerun={pendingRerun}
            onConfirmRerun={confirmRerun}
            onCancelRerun={cancelRerun}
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
            onCopyReply={copyReply}
            onApplyToSuggestions={(id, content) => void applyToSuggestions(id, content)}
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
    </SeoSpecialistContextStore.Provider>
  )
}

/** The header/toolbar trigger: opens the panel on the whole audit. */
export function SeoSpecialistTrigger({ className }: { className?: string }) {
  const api = useSeoSpecialist()
  if (!api) return null
  return (
    <button
      type="button"
      onClick={() => api.open(null)}
      className={cn(
        "group relative inline-flex h-8 items-center gap-1.5 overflow-hidden rounded-full border border-violet-500/25 bg-gradient-to-r from-violet-500/10 via-background to-sky-500/10 px-3 text-xs font-semibold text-foreground shadow-sm transition-all duration-300 hover:-translate-y-px hover:border-violet-500/45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        className,
      )}
    >
      <Sparkles className="size-3.5 text-violet-600 dark:text-violet-300" aria-hidden />
      Ask SEO specialist
    </button>
  )
}
