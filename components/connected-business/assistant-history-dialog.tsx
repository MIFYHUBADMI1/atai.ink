"use client"

import { Check, History, Loader2, MessageSquare, Pencil, Plus, Trash2, X } from "lucide-react"
import { useEffect, useState } from "react"

import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { relativeTime } from "@/lib/client/format"
import type { AssistantConversationSummary } from "@/lib/types/assistant-conversation"
import { cn } from "@/lib/utils"

/**
 * The saved-chat drawer shared by the SEO Specialist and the Analytics Team.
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
  onOpenChat: (id: string) => void
  onNewChat: () => void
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
      <DialogContent className="flex max-h-[85vh] w-full max-w-md flex-col gap-0 overflow-hidden rounded-2xl p-0">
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
    await onRename(renamingId, title)
    setSaving(false)
    setRenamingId(null)
  }

  return (
    <>
      <div className="border-b border-border px-5 py-4">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <History className="size-4 text-violet-600 dark:text-violet-300" aria-hidden />
          {assistantName} history
        </h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Every chat is saved. Open one to continue it, rename it, or delete it.
        </p>
      </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-2 py-2">
          {loading && items.length === 0 ? (
            <div className="flex items-center justify-center gap-2 px-4 py-10 text-xs text-muted-foreground">
              <Loader2 className="size-3.5 animate-spin" aria-hidden />
              Loading your chats…
            </div>
          ) : items.length === 0 ? (
            <div className="flex flex-col items-center gap-2 px-6 py-10 text-center">
              <span className="grid size-10 place-items-center rounded-full bg-muted text-muted-foreground">
                <MessageSquare className="size-4" aria-hidden />
              </span>
              <p className="text-sm font-medium">No saved chats yet</p>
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
                        "group flex items-start gap-2 rounded-xl border border-transparent px-2.5 py-2 transition-colors",
                        active ? "border-violet-500/25 bg-violet-500/5" : "hover:bg-muted/50",
                      )}
                    >
                      {renaming ? (
                        <div className="flex min-w-0 flex-1 flex-col gap-2 py-0.5">
                          <Input
                            value={renameDraft}
                            onChange={(event) => setRenameDraft(event.target.value)}
                            onKeyDown={(event) => {
                              if (event.key === "Enter") void saveRename()
                              if (event.key === "Escape") setRenamingId(null)
                            }}
                            maxLength={80}
                            autoFocus
                            aria-label="Chat name"
                            className="h-8 text-sm"
                          />
                          <div className="flex items-center gap-1.5">
                            <Button size="sm" className="h-7 px-2 text-xs" onClick={() => void saveRename()} disabled={saving}>
                              <Check className="mr-1 size-3.5" aria-hidden />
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
                            className="min-w-0 flex-1 text-left"
                          >
                            <span className="flex items-center gap-1.5">
                              <span className="truncate text-sm font-medium">{item.title}</span>
                              {active ? (
                                <span className="shrink-0 rounded-full bg-violet-500/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-violet-700 dark:text-violet-300">
                                  Open
                                </span>
                              ) : null}
                            </span>
                            <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                              {relativeTime(item.updatedAt)} · {item.messageCount} message
                              {item.messageCount === 1 ? "" : "s"}
                              {item.preview ? ` · ${item.preview}` : ""}
                            </span>
                          </button>
                          <div className="flex shrink-0 items-center gap-0.5">
                            <Button
                              size="icon-sm"
                              variant="ghost"
                              aria-label={`Rename ${item.title}`}
                              onClick={() => startRename(item)}
                            >
                              <Pencil className="size-3.5" aria-hidden />
                            </Button>
                            <Button
                              size="icon-sm"
                              variant="ghost"
                              aria-label={`Delete ${item.title}`}
                              onClick={() => setConfirmingId(item.id)}
                              className="text-muted-foreground hover:text-destructive"
                            >
                              <Trash2 className="size-3.5" aria-hidden />
                            </Button>
                          </div>
                        </>
                      )}
                    </div>
                    {confirming ? (
                      <div className="mt-1 flex flex-wrap items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-2.5 py-2">
                        <p className="min-w-0 flex-1 text-xs text-destructive">Delete this chat and its transcript?</p>
                        <Button
                          size="sm"
                          variant="destructive"
                          className="h-7 px-2 text-xs"
                          onClick={() => {
                            void onDelete(item.id)
                            setConfirmingId(null)
                          }}
                        >
                          Delete
                        </Button>
                        <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => setConfirmingId(null)}>
                          Keep
                        </Button>
                      </div>
                    ) : null}
                  </li>
                )
              })}
            </ul>
          )}
          {error ? <p className="px-3 py-2 text-xs text-destructive">{error}</p> : null}
        </div>

      <div className="flex items-center justify-between gap-2 border-t border-border px-4 py-3">
          <Button
            size="sm"
            variant="outline"
            className="h-8 text-xs"
            onClick={() => {
              onNewChat()
              onClose()
            }}
          >
            <Plus className="mr-1 size-3.5" aria-hidden />
            New chat
          </Button>
        <Button size="sm" variant="ghost" className="h-8 text-xs" onClick={onClose}>
          <X className="mr-1 size-3.5" aria-hidden />
          Close
        </Button>
      </div>
    </>
  )
}
