"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import useSWR from "swr"
import { toast } from "sonner"
import {
  ArrowRight,
  CheckCircle2,
  FileText,
  Loader2,
  Lock,
  PenLine,
  Send,
  Trash2,
  X,
} from "lucide-react"

import { Chip, type ChipTone } from "@/components/connected-business/page-ui"
import { GrowthOptionsDialog } from "@/components/connected-business/growth-options-dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { deleteJson, jsonFetcher, patchJson, postJson } from "@/lib/client/api"
import { wordCount } from "@/lib/blog/content"
import {
  CONTRIBUTION_LICENCE,
  CONTRIBUTION_STATUS_LABELS,
  MIN_CONTRIBUTION_WORDS,
  isEditableContribution,
  submissionBlockers,
  type BlogContributionView,
  type ContributionStatus,
} from "@/lib/blog/contribution-types"
import type { BlogStudioSnapshot } from "@/lib/connected-business/blog-studio"
import { cn } from "@/lib/utils"

/**
 * The Blog Studio.
 *
 * A founder writes a post for the *Atai* blog, submits it, and an editor
 * decides. Nothing is published from this screen: "Submit for review" is the
 * last thing it can do, which is what the package promises.
 */

const STATUS_TONE: Record<ContributionStatus, ChipTone> = {
  draft: "muted",
  in_review: "primary",
  approved: "success",
  rejected: "warning",
  withdrawn: "muted",
}

interface DraftForm {
  title: string
  description: string
  category: string
  tags: string
  excerpt: string
  body: string
}

const EMPTY_FORM: DraftForm = { title: "", description: "", category: "", tags: "", excerpt: "", body: "" }

function toPayload(form: DraftForm) {
  return {
    title: form.title,
    description: form.description,
    excerpt: form.excerpt || undefined,
    body: form.body,
    category: form.category,
    tags: form.tags
      .split(",")
      .map((tag) => tag.trim())
      .filter(Boolean)
      .slice(0, 24),
    seo: {},
  }
}

function formatDate(ms: number | null): string {
  if (!ms) return ""
  return new Date(ms).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })
}

export function BlogStudio({
  businessId,
  initial,
  businessName,
  siteUrl,
  canBuy,
}: {
  businessId: string
  initial: BlogStudioSnapshot
  businessName?: string
  siteUrl?: string | null
  canBuy?: boolean
}) {
  const { data, mutate } = useSWR<BlogStudioSnapshot>(`/api/businesses/${businessId}/blog`, jsonFetcher, {
    fallbackData: initial,
  })
  const [editing, setEditing] = useState<BlogContributionView | null>(null)
  const [creating, setCreating] = useState(false)
  const [form, setForm] = useState<DraftForm>(EMPTY_FORM)
  const [busy, setBusy] = useState<"save" | "submit" | null>(null)
  const [error, setError] = useState<string | null>(null)

  const contributions = data?.contributions ?? []
  const creditRemaining = data?.entitlements.postCreditsRemaining ?? 0
  const hasPurchase = Boolean(data?.entitlements.purchaseId)
  const words = useMemo(() => wordCount(form.body), [form.body])
  const blockers = submissionBlockers({
    title: form.title,
    description: form.description,
    body: form.body,
    category: form.category,
    words,
    creditRemaining,
  })

  function startNew() {
    setEditing(null)
    setCreating(true)
    setError(null)
    setForm({ ...EMPTY_FORM, category: data?.categories[0]?.slug ?? "" })
  }

  function startEdit(contribution: BlogContributionView) {
    setCreating(false)
    setEditing(contribution)
    setError(null)
    setForm({
      title: contribution.title,
      description: contribution.description,
      category: contribution.category || (data?.categories[0]?.slug ?? ""),
      tags: contribution.tags.join(", "),
      excerpt: "",
      body: contribution.body,
    })
  }

  function cancel() {
    setCreating(false)
    setEditing(null)
    setError(null)
  }

  async function save(): Promise<BlogContributionView | null> {
    setBusy("save")
    setError(null)
    try {
      if (editing) {
        const saved = await patchJson<{ contribution: BlogContributionView }>(
          `/api/businesses/${businessId}/blog/${editing.id}`,
          toPayload(form),
        )
        await mutate()
        toast.success("Draft saved.")
        return saved.contribution
      }
      const created = await postJson<{ contribution: BlogContributionView }>(
        `/api/businesses/${businessId}/blog`,
        toPayload(form),
      )
      await mutate()
      setEditing(created.contribution)
      setCreating(false)
      toast.success("Draft saved.")
      return created.contribution
    } catch (e) {
      setError(e instanceof Error ? e.message : "The draft could not be saved.")
      return null
    } finally {
      setBusy(null)
    }
  }

  async function submit() {
    setBusy("submit")
    setError(null)
    try {
      const contribution = await save()
      if (!contribution) return
      const submitted = await postJson<{ contribution: BlogContributionView }>(
        `/api/businesses/${businessId}/blog/${contribution.id}/submit`,
      )
      await mutate()
      cancel()
      toast.success(
        submitted.contribution.status === "in_review"
          ? "Sent to an editor. You will see the decision here."
          : "Submitted.",
      )
    } catch (e) {
      setError(e instanceof Error ? e.message : "The post could not be submitted.")
    } finally {
      setBusy(null)
    }
  }

  async function remove(contribution: BlogContributionView) {
    setError(null)
    try {
      await deleteJson(`/api/businesses/${businessId}/blog/${contribution.id}`)
      await mutate()
      if (editing?.id === contribution.id) cancel()
      toast.success("Draft deleted.")
    } catch (e) {
      setError(e instanceof Error ? e.message : "The draft could not be deleted.")
    }
  }

  if (!hasPurchase) {
    return (
      <div className="flex flex-col items-start gap-3 rounded-2xl border border-dashed border-border bg-card p-6">
        <span className="grid size-10 place-items-center rounded-xl bg-muted text-muted-foreground">
          <Lock className="size-4" aria-hidden />
        </span>
        <div>
          <h2 className="text-sm font-semibold">The Blog Studio comes with a Growth Package</h2>
          <p className="mt-1 max-w-xl text-sm leading-6 text-muted-foreground">
            A package includes blog posts for the Atai blog, written by you and reviewed by our editors. Choose a
            package to open the studio.
          </p>
        </div>
        <GrowthOptionsDialog
          businessId={businessId}
          businessName={businessName}
          siteUrl={siteUrl}
          canBuy={canBuy}
          initialOption="seo"
          triggerLabel="Choose a package"
        />
      </div>
    )
  }

  const open = creating || editing !== null

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,320px)_minmax(0,1fr)]">
      <section className="flex min-w-0 flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
            {contributions.length === 1 ? "1 post" : `${contributions.length} posts`}
          </p>
          <Button type="button" size="sm" onClick={startNew} disabled={creditRemaining === 0 && contributions.length === 0}>
            <PenLine className="mr-1 size-3.5" aria-hidden />
            New post
          </Button>
        </div>

        <div className="flex items-center gap-2 rounded-xl border border-border bg-card px-3 py-2">
          <FileText className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
          <p className="text-xs text-muted-foreground">
            <span className="font-medium text-foreground">{creditRemaining}</span> of{" "}
            {data?.entitlements.postCreditsTotal ?? 0} post credits left
          </p>
        </div>

        {contributions.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground">
            No posts yet. Write your first one — it goes to an editor before it is published.
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {contributions.map((contribution) => (
              <li
                key={contribution.id}
                className={cn(
                  "flex min-w-0 flex-col gap-1.5 rounded-xl border p-3",
                  editing?.id === contribution.id ? "border-primary/40 bg-primary/5" : "border-border bg-card",
                )}
              >
                <div className="flex min-w-0 items-start justify-between gap-2">
                  <p className="min-w-0 break-words text-sm font-medium">{contribution.title}</p>
                  <Chip tone={STATUS_TONE[contribution.status]}>{CONTRIBUTION_STATUS_LABELS[contribution.status]}</Chip>
                </div>
                <p className="text-xs text-muted-foreground">
                  {contribution.words} words · {formatDate(contribution.submittedAt ?? contribution.updatedAt)}
                </p>
                {contribution.status === "rejected" && contribution.reviewNote ? (
                  <p className="rounded-lg bg-amber-500/10 px-2 py-1.5 text-xs leading-5 text-amber-800 dark:text-amber-300">
                    Editor: {contribution.reviewNote}
                  </p>
                ) : null}
                <div className="flex flex-wrap items-center gap-2">
                  {isEditableContribution(contribution.status) ? (
                    <Button type="button" size="sm" variant="ghost" onClick={() => startEdit(contribution)}>
                      {contribution.status === "rejected" ? "Fix it" : "Edit"}
                    </Button>
                  ) : null}
                  {contribution.status === "draft" ? (
                    <Button type="button" size="sm" variant="ghost" onClick={() => void remove(contribution)}>
                      <Trash2 className="size-3.5" aria-hidden />
                    </Button>
                  ) : null}
                  {contribution.publicUrl ? (
                    <Link
                      href={contribution.publicUrl}
                      className="text-xs font-medium text-primary underline-offset-4 hover:underline"
                    >
                      Read it
                    </Link>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="min-w-0 rounded-2xl border border-border bg-card p-4 sm:p-5">
        {!open ? (
          <div className="flex flex-col items-start gap-3">
            <span className="grid size-10 place-items-center rounded-xl bg-primary/10 text-primary">
              <PenLine className="size-4" aria-hidden />
            </span>
            <div>
              <h2 className="text-sm font-semibold">Write a post for the Atai blog</h2>
              <p className="mt-1 max-w-xl text-sm leading-6 text-muted-foreground">
                Share what you learned running {""}
                this business. Your post is edited by the Atai team before it is published — and a post credit is spent
                when you submit it, not when you start.
              </p>
            </div>
            <Button type="button" size="sm" onClick={startNew}>
              Start writing
              <ArrowRight className="ml-1 size-3.5" aria-hidden />
            </Button>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold">{editing ? "Edit post" : "New post"}</h2>
              <Button type="button" size="sm" variant="ghost" onClick={cancel}>
                <X className="size-3.5" aria-hidden />
              </Button>
            </div>

            {error ? (
              <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
                {error}
              </p>
            ) : null}

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5 sm:col-span-2">
                <Label htmlFor="post-title">Title</Label>
                <Input
                  id="post-title"
                  value={form.title}
                  maxLength={200}
                  onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))}
                  placeholder="How we doubled repeat orders with one email"
                />
              </div>
              <div className="flex flex-col gap-1.5 sm:col-span-2">
                <Label htmlFor="post-description">Description</Label>
                <Textarea
                  id="post-description"
                  value={form.description}
                  rows={2}
                  maxLength={320}
                  onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))}
                  placeholder="One or two sentences. This is the search snippet."
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="post-category">Category</Label>
                <select
                  id="post-category"
                  value={form.category}
                  onChange={(event) => setForm((current) => ({ ...current, category: event.target.value }))}
                  className="h-9 rounded-md border border-input bg-transparent px-3 text-sm shadow-xs"
                >
                  {(data?.categories ?? []).map((category) => (
                    <option key={category.slug} value={category.slug}>
                      {category.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="post-tags">Tags</Label>
                <Input
                  id="post-tags"
                  value={form.tags}
                  onChange={(event) => setForm((current) => ({ ...current, tags: event.target.value }))}
                  placeholder="retention, email"
                />
              </div>
              <div className="flex flex-col gap-1.5 sm:col-span-2">
                <div className="flex items-center justify-between">
                  <Label htmlFor="post-body">Post</Label>
                  <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
                    {words} words · {MIN_CONTRIBUTION_WORDS} minimum
                  </span>
                </div>
                <Textarea
                  id="post-body"
                  value={form.body}
                  rows={18}
                  className="font-mono text-[13px] leading-6"
                  onChange={(event) => setForm((current) => ({ ...current, body: event.target.value }))}
                  placeholder={"## The problem\n\nWhat was broken, and what it cost you.\n\n## What we changed\n\n..."}
                />
                <p className="text-xs text-muted-foreground">
                  Markdown: `##` for a heading, `-` for a list, `[text](url)` for a link.
                </p>
              </div>
            </div>

            {blockers.length > 0 ? (
              <ul className="flex flex-col gap-1 rounded-xl bg-muted/60 p-3 text-xs text-muted-foreground">
                {blockers.map((blocker) => (
                  <li key={blocker}>· {blocker}</li>
                ))}
              </ul>
            ) : null}

            <p className="text-xs leading-5 text-muted-foreground">{CONTRIBUTION_LICENCE}</p>

            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" variant="outline" size="sm" disabled={busy !== null} onClick={() => void save()}>
                {busy === "save" ? <Loader2 className="mr-1 size-3.5 animate-spin" aria-hidden /> : null}
                Save draft
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={busy !== null || blockers.length > 0}
                onClick={() => void submit()}
              >
                {busy === "submit" ? (
                  <Loader2 className="mr-1 size-3.5 animate-spin" aria-hidden />
                ) : (
                  <Send className="mr-1 size-3.5" aria-hidden />
                )}
                Submit for review
              </Button>
              {blockers.length === 0 ? (
                <span className="inline-flex items-center gap-1 text-xs text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="size-3.5" aria-hidden />
                  Ready for an editor
                </span>
              ) : null}
            </div>
          </div>
        )}
      </section>
    </div>
  )
}
