"use client"

import { useState } from "react"
import Link from "next/link"
import useSWR from "swr"
import { toast } from "sonner"
import { CheckCircle2, ExternalLink, Loader2, Undo2 } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { jsonFetcher, patchJson } from "@/lib/client/api"
import type { BlogContributionQueueView } from "@/lib/blog/contribution-types"

/**
 * The review queue.
 *
 * Approve publishes through the one publish path (status, IndexNow,
 * newsletter); send back returns the post to the founder's draft with a
 * reason. Nothing here can delete a founder's work.
 */
export function ContributionQueue({ initial }: { initial: BlogContributionQueueView[] }) {
  const { data, mutate } = useSWR<{ queue: BlogContributionQueueView[] }>(
    "/api/admin/blog/contributions",
    jsonFetcher,
    { fallbackData: { queue: initial } },
  )
  const [notes, setNotes] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const queue = data?.queue ?? []

  async function act(row: BlogContributionQueueView, action: "approve" | "reject") {
    setBusy(`${row.id}:${action}`)
    setError(null)
    try {
      const result = await patchJson<{ contribution: { status: string } }>(
        `/api/admin/blog/contributions/${row.id}`,
        { action, note: action === "reject" ? (notes[row.id] ?? "") : undefined },
      )
      await mutate()
      if (action === "approve") {
        toast.success(`${row.title} is published.`, {
          description: "The newsletter announcement and the IndexNow ping ran on the same publish path.",
        })
      } else {
        toast.success(`${row.title} is back with ${row.authorEmail}.`, {
          description: "The founder can edit it and submit again without spending another credit.",
        })
      }
      void result
    } catch (e) {
      setError(e instanceof Error ? e.message : "The review action failed.")
    } finally {
      setBusy(null)
    }
  }

  if (queue.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-border p-6">
        <p className="text-sm font-medium">Nothing is waiting for review</p>
        <p className="mt-1 text-sm text-muted-foreground">
          Posts founders submit from the Blog Studio appear here, oldest first.
        </p>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      {error ? (
        <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      ) : null}

      {queue.map((row) => (
        <article key={row.id} className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-4 sm:p-5">
          <div className="flex min-w-0 flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <h3 className="break-words text-sm font-semibold">{row.title}</h3>
              <p className="mt-1 text-xs text-muted-foreground">
                {row.businessName} · {row.authorEmail} · {row.words} words
              </p>
            </div>
            <Link
              href={`/admin/blog/articles/${row.articleId}`}
              className="inline-flex items-center gap-1 text-xs font-medium text-primary underline-offset-4 hover:underline"
            >
              Open in the editor
              <ExternalLink className="size-3" aria-hidden />
            </Link>
          </div>

          <Textarea
            value={notes[row.id] ?? ""}
            onChange={(event) => setNotes((current) => ({ ...current, [row.id]: event.target.value }))}
            rows={2}
            maxLength={2000}
            placeholder="What needs to change? The founder sees this word for word."
            aria-label={`Review note for ${row.title}`}
          />

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              disabled={busy !== null}
              onClick={() => void act(row, "approve")}
            >
              {busy === `${row.id}:approve` ? (
                <Loader2 className="mr-1 size-3.5 animate-spin" aria-hidden />
              ) : (
                <CheckCircle2 className="mr-1 size-3.5" aria-hidden />
              )}
              Approve &amp; publish
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={busy !== null || (notes[row.id] ?? "").trim().length < 10}
              onClick={() => void act(row, "reject")}
            >
              {busy === `${row.id}:reject` ? (
                <Loader2 className="mr-1 size-3.5 animate-spin" aria-hidden />
              ) : (
                <Undo2 className="mr-1 size-3.5" aria-hidden />
              )}
              Send back for changes
            </Button>
            {(notes[row.id] ?? "").trim().length < 10 ? (
              <span className="text-xs text-muted-foreground">Write a reason before sending it back.</span>
            ) : null}
          </div>
        </article>
      ))}
    </div>
  )
}
