"use client"

import { useRouter } from "next/navigation"
import { useTransition } from "react"
import { History, Plus } from "lucide-react"

import { Button } from "@/components/ui/button"
import type { CofounderConversationSummary } from "@/lib/cofounder/workspace-types"

/**
 * The plan page's own history control.
 *
 * The workspace header's "Ask your AI co-founder" button is redundant here —
 * the page *is* the co-founder — so it is replaced by the thing a planning
 * page actually needs: a way back to an earlier thread.
 */
export function PlanThreadPicker({
  businessId,
  threads,
  currentId,
}: {
  businessId: string
  threads: Array<Pick<CofounderConversationSummary, "id" | "title" | "updatedAt">>
  currentId: string | null
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const base = `/business/${businessId}/plan`
  const value = currentId ?? "new"

  function go(next: string) {
    startTransition(() => {
      router.push(
        next === "new" ? `${base}?new=1` : `${base}?thread=${encodeURIComponent(next)}`,
      )
    })
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <label className="sr-only" htmlFor="plan-thread">
        Saved plan
      </label>
      <div className="relative min-w-0">
        <History
          className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
          aria-hidden
        />
        <select
          id="plan-thread"
          value={value}
          disabled={pending}
          onChange={(event) => go(event.target.value)}
          className="h-8 max-w-[20rem] min-w-[11rem] truncate rounded-lg border border-border bg-background pr-2 pl-8 text-xs text-foreground outline-none focus:border-primary disabled:opacity-60"
        >
          <option value="new">New plan</option>
          {threads.map((thread) => (
            <option key={thread.id} value={thread.id}>
              {thread.title}
            </option>
          ))}
        </select>
      </div>
      <Button
        type="button"
        size="sm"
        variant="outline"
        className="h-8"
        disabled={pending || value === "new"}
        onClick={() => go("new")}
      >
        <Plus className="mr-1.5 size-3.5" aria-hidden />
        New plan
      </Button>
    </div>
  )
}
