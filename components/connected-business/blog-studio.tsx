"use client"

import { useState } from "react"
import Link from "next/link"
import useSWR from "swr"
import { toast } from "sonner"
import { ArrowRight, FileText, Loader2, Lock, PenLine, Trash2 } from "lucide-react"

import { BlogArticleEditor } from "@/components/connected-business/blog-article-editor"
import { BlogWritingPlaybookDownload } from "@/components/connected-business/blog-writing-playbook-download"
import { Chip, SectionCard, type ChipTone } from "@/components/connected-business/page-ui"
import { GrowthOptionsDialog } from "@/components/connected-business/growth-options-dialog"
import { Button } from "@/components/ui/button"
import { deleteJson, jsonFetcher } from "@/lib/client/api"
import {
  CONTRIBUTION_STATUS_LABELS,
  isEditableContribution,
  type BlogContributionView,
  type ContributionStatus,
} from "@/lib/blog/contribution-types"
import type { BlogStudioSnapshot } from "@/lib/connected-business/blog-studio"

/**
 * The Blog Studio.
 *
 * A founder writes a post for the *Atai* blog, submits it, and an editor
 * decides. The editor mirrors the admin Content Studio, but the only actions
 * are "Save draft" and "Submit for review" — nothing is published from here,
 * which is what the Growth Package promises.
 */

const STATUS_TONE: Record<ContributionStatus, ChipTone> = {
  draft: "muted",
  in_review: "primary",
  approved: "success",
  rejected: "warning",
  withdrawn: "muted",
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
  blogSiteUrl,
  canBuy,
}: {
  businessId: string
  initial: BlogStudioSnapshot
  businessName?: string
  siteUrl?: string | null
  blogSiteUrl: string
  canBuy?: boolean
}) {
  const { data, mutate } = useSWR<BlogStudioSnapshot>(`/api/businesses/${businessId}/blog`, jsonFetcher, {
    fallbackData: initial,
  })
  const [editing, setEditing] = useState<BlogContributionView | null>(null)
  const [creating, setCreating] = useState(false)
  const [removing, setRemoving] = useState<string | null>(null)

  const contributions = data?.contributions ?? []
  const creditRemaining = data?.entitlements.postCreditsRemaining ?? 0
  const hasPurchase = Boolean(data?.entitlements.purchaseId)
  const open = creating || editing !== null

  function startNew() {
    setEditing(null)
    setCreating(true)
  }

  function startEdit(contribution: BlogContributionView) {
    setEditing(contribution)
    setCreating(false)
  }

  function close() {
    setCreating(false)
    setEditing(null)
  }

  function handleSaved(contribution: BlogContributionView) {
    void mutate()
    setEditing(contribution)
    setCreating(false)
  }

  async function remove(contribution: BlogContributionView) {
    if (!window.confirm("Delete this draft? This cannot be undone.")) return
    setRemoving(contribution.id)
    try {
      await deleteJson(`/api/businesses/${businessId}/blog/${contribution.id}`)
      await mutate()
      if (editing?.id === contribution.id) close()
      toast.success("Draft deleted.")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The draft could not be deleted.")
    } finally {
      setRemoving(null)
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

  if (open) {
    return (
      <BlogArticleEditor
        businessId={businessId}
        contribution={editing}
        categories={data?.categories ?? []}
        businessName={businessName ?? "Your business"}
        blogSiteUrl={blogSiteUrl}
        creditRemaining={creditRemaining}
        onSaved={handleSaved}
        onClose={close}
      />
    )
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
      <SectionCard
        icon={FileText}
        title="Your posts"
        description="Write for the Atai blog. An editor reviews every post before it is published."
        actions={
          <Button type="button" size="sm" onClick={startNew}>
            <PenLine className="mr-1 size-3.5" aria-hidden />
            New post
          </Button>
        }
      >
        {contributions.length === 0 ? (
          <div className="flex flex-col items-start gap-3 rounded-xl border border-dashed border-border p-4">
            <p className="text-sm text-muted-foreground">
              No posts yet. Write your first one — it goes to an editor before it is published.
            </p>
            <Button type="button" size="sm" onClick={startNew}>
              Start writing
              <ArrowRight className="ml-1 size-3.5" aria-hidden />
            </Button>
          </div>
        ) : (
          <ul className="flex flex-col gap-2">
            {contributions.map((contribution) => (
              <li
                key={contribution.id}
                className="flex min-w-0 flex-col gap-2 rounded-xl border border-border bg-background p-3 sm:flex-row sm:items-start sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="min-w-0 break-words text-sm font-medium">{contribution.title}</p>
                    <Chip tone={STATUS_TONE[contribution.status]}>
                      {CONTRIBUTION_STATUS_LABELS[contribution.status]}
                    </Chip>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {contribution.words} words ·{" "}
                    {formatDate(contribution.submittedAt ?? contribution.updatedAt)}
                  </p>
                  {contribution.status === "rejected" && contribution.reviewNote ? (
                    <p className="mt-2 rounded-lg bg-amber-500/10 px-2 py-1.5 text-xs leading-5 text-amber-800 dark:text-amber-300">
                      Editor: {contribution.reviewNote}
                    </p>
                  ) : null}
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-1">
                  {isEditableContribution(contribution.status) ? (
                    <Button type="button" size="sm" variant="ghost" onClick={() => startEdit(contribution)}>
                      {contribution.status === "rejected" ? "Fix it" : "Edit"}
                    </Button>
                  ) : null}
                  {contribution.status === "draft" ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => void remove(contribution)}
                      disabled={removing === contribution.id}
                      aria-label="Delete draft"
                    >
                      {removing === contribution.id ? (
                        <Loader2 className="size-3.5 animate-spin" aria-hidden />
                      ) : (
                        <Trash2 className="size-3.5" aria-hidden />
                      )}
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
      </SectionCard>

      <aside className="space-y-4">
        <div className="flex items-center gap-2 rounded-xl border border-border bg-card px-3 py-2">
          <FileText className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
          <p className="text-xs text-muted-foreground">
            <span className="font-medium text-foreground">{creditRemaining}</span> of{" "}
            {data?.entitlements.postCreditsTotal ?? 0} post credits left
          </p>
        </div>

        <SectionCard
          title="Writing playbook"
          description="The format, examples and indexing checks behind a strong Atai post."
        >
          <div className="space-y-3">
            <ul className="space-y-1 text-xs leading-5 text-muted-foreground">
              <li>· The layout rules that create the sidebar, FAQ and cards.</li>
              <li>· A fill-in template and six article shapes.</li>
              <li>· How to check Google, Bing and AI answers.</li>
            </ul>
            <BlogWritingPlaybookDownload label="Download the playbook (.md)" className="w-full" />
          </div>
        </SectionCard>

        <SectionCard
          title="How review works"
          description="You write, an editor checks, Atai publishes."
        >
          <ol className="space-y-2 text-sm leading-6 text-muted-foreground">
            <li>
              <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-primary">01</span> Write the
              post and save a draft.
            </li>
            <li>
              <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-primary">02</span> Submit it for
              review. A post credit is spent now, not when you start.
            </li>
            <li>
              <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-primary">03</span> An editor
              reads it and may send it back with notes. Fixing and resubmitting never costs another credit.
            </li>
            <li>
              <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-primary">04</span> Approved
              posts are published on the Atai blog with your byline.
            </li>
          </ol>
        </SectionCard>
      </aside>
    </div>
  )
}
