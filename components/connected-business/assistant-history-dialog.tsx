"use client"

import { Check, History, Loader2, MessageSquare, Pencil, Plus, Trash2 } from "lucide-react"
import { useEffect, useState } from "react"

import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { relativeTime } from "@/lib/client/format"
import type { AssistantConversationSummary } from "@/lib/types/assistant-conversation"
import { cn } from "@/lib/utils"

/**
 * The saved-chat drawer shared by the SEO Specialist, the Analytics Team and
 * the co-founder.
 *
 * One row per conversation: open it to continue, rename it in place, or delete
 * it after a confirm. Deleting is the only destructive action here, so it is
 * the only one that asks twice.
 */
export interface AssistantHistoryProps {
  assistantName: string
  items: AssistantConversationSummary[]
  loading: boolean
  error: string | null
  activeId: string | null
  /** A reply is streaming: switching transcripts would misfile it. */
  busy?: boolean
  onOpenChat: (id: string) => void
  /** Returns false when a new chat could not be started, so the drawer stays open. */
  onNewChat: () => Promise<boolean> | boolean | void
  onRename: (id: string, title: string) => Promise<boolean> | void
  onDelete: (id: string) => Promise<boolean> | void
}

export function AssistantHistoryDialog({
  open,
  onOpenChange,
  ...props
}: AssistantHistoryProps & { open: boolean; onOpenChange: (open: boolean) => void }) {
  // A fresh body per opening: a rename box or a delete confirm left behind
  // last time must not greet the founder when the drawer reopens.
  const [session, setSession] = useState(0)
  useEffect(() => {
    if (!open) setSession((value) => value + 1)
  }, [open])
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[min(85dvh,40rem)] w-[calc(100%-2rem)] max-w-md flex-col gap-0 overflow-hidden rounded-2xl p-0 sm:max-w-md">
        <DialogTitle className="sr-only">{props.assistantName} history</DialogTitle>
        <DialogDescription className="sr-only">
          Open a saved chat to continue it, rename it, or delete it.
        </DialogDescription>
        <AssistantHistoryBody key={session} {...props} onClose={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  )
}

/**
 * The drawer's contents without the portal, so the list is testable in the
 * `node` suite (`renderToStaticMarkup` cannot see inside a Radix portal).
 */
export function AssistantHistoryBody({
  assistantName,
  items,
  loading,
  error,
  activeId,
  busy = false,
  onOpenChat,
  onNewChat,
  onRename,
  onDelete,
  onClose,
}: AssistantHistoryProps & { onClose: () => void }) {
  const [renamingId, setRenamingId] = useState<string | null>(null)
  const [renameDraft, setRenameDraft] = useState("")
  const [confirmingId, setConfirmingId] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [creating, setCreating] = useState(false)

  const startRename = (item: AssistantConversationSummary) => {
    setConfirmingId(null)
    setRenamingId(item.id)
    setRenameDraft(item.title)
  }

  const saveRename = async () => {
    if (!renamingId || saving) return
    const title = renameDraft.trim()
    if (!title) return
    setSaving(true)
    const saved = await onRename(renamingId, title)
    setSaving(false)
    // A failed rename keeps the box open, so the name is not lost silently.
    if (saved !== false) setRenamingId(null)
  }

  const startNewChat = async () => {
    if (creating) return
    setCreating(true)
    const started = await onNewChat()
    setCreating(false)
    if (started !== false) onClose()
  }

  const empty = items.length === 0

  return (
    <>
      <div className="border-b border-border px-5 py-4 pr-12">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <span className="grid size-6 place-items-center rounded-md bg-primary/10 text-primary">
            <History className="size-3.5" aria-hidden />
          </span>
          {assistantName} history
        </h2>
        <p className="mt-1 text-xs leading-5 text-muted-foreground">
          Every chat is saved. Open one to continue it, rename it, or delete it.
        </p>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 py-2" aria-busy={loading}>
        {loading && empty ? (
          <ul className="flex flex-col gap-1" aria-hidden>
            {[0, 1, 2].map((row) => (
              <li key={row} className="rounded-xl px-2.5 py-2.5">
                <Skeleton className="h-3.5 w-2/3" />
                <Skeleton className="mt-2 h-2.5 w-1/3" />
              </li>
            ))}
          </ul>
        ) : empty ? (
          <div className="flex flex-col items-center gap-2 px-6 py-10 text-center">
            <span className="grid size-10 place-items-center rounded-full bg-muted text-muted-foreground">
              <MessageSquare className="size-4" aria-hidden />
            </span>
            <p className="text-sm font-medium text-foreground">No saved chats yet</p>
            <p className="max-w-[28ch] text-xs leading-5 text-muted-foreground">
              Ask your first question — it is saved here the moment it is answered.
            </p>
          </div>
        ) : (
          <ul className="flex flex-col gap-1">
            {items.map((item) => {
              const active = item.id === activeId
              const renaming = renamingId === item.id
              const confirming = confirmingId === item.id
              return (
                <li key={item.id}>
                  <div
                    className={cn(
                      "group flex items-start gap-1 rounded-xl border border-transparent px-2 py-1.5 transition-colors",
                      active ? "border-primary/25 bg-primary/5" : "hover:bg-muted/60",
                    )}
                  >
                    {renaming ? (
                      <div className="flex min-w-0 flex-1 flex-col gap-2 py-0.5">
                        <Input
                          value={renameDraft}
                          onChange={(event) => setRenameDraft(event.target.value)}
                          onKeyDown={(event) => {
                            if (event.key === "Enter") {
                              event.preventDefault()
                              void saveRename()
                            }
                            if (event.key === "Escape") {
                              event.preventDefault()
                              setRenamingId(null)
                            }
                          }}
                          maxLength={80}
                          autoFocus
                          aria-label="Chat name"
                          className="h-8 text-sm"
                        />
                        <div className="flex items-center gap-1.5">
                          <Button
                            size="sm"
                            className="h-7 px-2 text-xs"
                            onClick={() => void saveRename()}
                            disabled={saving}
                          >
                            {saving ? (
                              <Loader2 className="mr-1 size-3.5 animate-spin" aria-hidden />
                            ) : (
                              <Check className="mr-1 size-3.5" aria-hidden />
                            )}
                            Save
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 px-2 text-xs"
                            onClick={() => setRenamingId(null)}
                          >
                            Cancel
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => onOpenChat(item.id)}
                          disabled={busy}
                          aria-current={active ? "true" : undefined}
                          className="min-w-0 flex-1 rounded-lg px-1 py-1 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          <span className="flex items-center gap-1.5">
                            <span className="truncate text-sm font-medium text-foreground">{item.title}</span>
                            {active ? (
                              <span className="shrink-0 rounded-full bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-primary">
                                Current
                              </span>
                            ) : null}
                          </span>
                          <span className="mt-0.5 block truncate text-[11px] text-muted-foreground">
                            {relativeTime(item.updatedAt)} · {item.messageCount} message
                            {item.messageCount === 1 ? "" : "s"}
                          </span>
                          {item.preview ? (
                            <span className="mt-1 block truncate text-xs text-muted-foreground/80">{item.preview}</span>
                          ) : null}
                        </button>
                        <div className="flex shrink-0 items-center gap-0.5">
                          <Button
                            size="icon-sm"
                            variant="ghost"
                            className="size-8 text-muted-foreground/70 hover:text-foreground"
                            aria-label={`Rename ${item.title}`}
                            onClick={() => startRename(item)}
                          >
                            <Pencil className="size-3.5" aria-hidden />
                          </Button>
                          <Button
                            size="icon-sm"
                            variant="ghost"
                            className="size-8 text-muted-foreground/70 hover:text-destructive"
                            aria-label={`Delete ${item.title}`}
                            disabled={busy}
                            onClick={() => setConfirmingId(confirmingId === item.id ? null : item.id)}
                          >
                            <Trash2 className="size-3.5" aria-hidden />
                          </Button>
                        </div>
                      </>
                    )}
                  </div>
                  {confirming ? (
                    <div
                      role="alertdialog"
                      aria-label="Delete this chat?"
                      className="mt-1 flex flex-wrap items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-2.5 py-2"
                    >
                      <p className="min-w-0 flex-1 text-xs text-destructive">Delete this chat and its transcript?</p>
                      <Button
                        size="sm"
                        variant="destructive"
                        className="h-7 px-2 text-xs"
                        onClick={() => {
                          setConfirmingId(null)
                          void onDelete(item.id)
                        }}
                      >
                        Delete
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 px-2 text-xs"
                        onClick={() => setConfirmingId(null)}
                      >
                        Keep
                      </Button>
                    </div>
                  ) : null}
                </li>
              )
            })}
          </ul>
        )}
      </div>

      {error ? (
        <p role="alert" className="border-t border-destructive/20 bg-destructive/5 px-5 py-2 text-xs text-destructive">
          {error}
        </p>
      ) : null}

      <div className="flex items-center justify-between gap-2 border-t border-border px-4 py-3">
        <Button
          size="sm"
          variant="outline"
          className="h-8 text-xs"
          onClick={() => void startNewChat()}
          disabled={creating || busy}
        >
          {creating ? (
            <Loader2 className="mr-1 size-3.5 animate-spin" aria-hidden />
          ) : (
            <Plus className="mr-1 size-3.5" aria-hidden />
          )}
          New chat
        </Button>
        <p className="min-w-0 truncate text-[11px] text-muted-foreground">
          {busy
            ? "Finish the reply to switch chats"
            : items.length > 0
              ? `${items.length} saved chat${items.length === 1 ? "" : "s"}`
              : loading
                ? "Loading…"
                : ""}
        </p>
      </div>
    </>
  )
}
