"use client"

import { useMemo, useState } from "react"
import { ExternalLink, History, RotateCcw, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { SectionCard } from "@/components/connected-business/page-ui"
import { platformLabel } from "@/lib/social/platforms"
import type { SocialPostView } from "@/lib/types/social"
import { SocialStatusChip, SocialTargetChip } from "./social-status"

type QueueTab = "all" | "drafts" | "scheduled" | "published" | "failed"

const TAB_LABEL: Record<QueueTab, string> = {
  all: "All",
  drafts: "Drafts",
  scheduled: "Scheduled",
  published: "Published",
  failed: "Failed",
}

function matchesTab(post: SocialPostView, tab: QueueTab): boolean {
  if (tab === "all") return true
  if (tab === "drafts") return post.status === "draft"
  if (tab === "scheduled") return post.status === "queued" || post.status === "scheduled" || post.status === "processing" || post.status === "retrying"
  if (tab === "published") return post.status === "posted" || post.status === "partial"
  return post.status === "error" || post.status === "needs_attention" || post.status === "cancelled"
}

function canCancel(post: SocialPostView): boolean {
  return (
    post.status === "draft" ||
    post.status === "queued" ||
    post.status === "scheduled" ||
    post.status === "retrying" ||
    (post.status === "needs_attention" && !post.postedAt)
  )
}

export function SocialPostList({
  posts,
  busy,
  onCancel,
  onRetry,
  onEdit,
}: {
  posts: SocialPostView[]
  busy: boolean
  onCancel: (post: SocialPostView) => Promise<void>
  onRetry?: (post: SocialPostView) => Promise<void>
  onEdit?: (post: SocialPostView) => void
}) {
  const [tab, setTab] = useState<QueueTab>("all")
  const visible = useMemo(() => posts.filter((post) => matchesTab(post, tab)), [posts, tab])

  return (
    <SectionCard
      icon={History}
      title="Posts"
      description="Every post Atai has requested, with the provider's per-platform result. A timeout stays queued until it is reconciled."
    >
      <div className="mb-4 flex flex-wrap gap-1.5">
        {(Object.keys(TAB_LABEL) as QueueTab[]).map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => setTab(item)}
            className={`rounded-full px-3 py-1.5 text-xs ${
              tab === item ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground hover:bg-muted/70"
            }`}
          >
            {TAB_LABEL[item]}
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border p-4 text-sm text-muted-foreground">
          Nothing in this tab yet.
        </p>
      ) : (
        <ul className="flex flex-col gap-3">
          {visible.map((post) => (
            <li key={post.id} className="rounded-2xl border border-border bg-background p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="break-words text-sm font-medium">{post.title}</p>
                  <p className="mt-1 line-clamp-2 break-words text-xs text-muted-foreground">{post.caption}</p>
                </div>
                <SocialStatusChip status={post.status} />
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-1.5">
                {post.platforms.map((platform) => {
                  const target = post.targets.find((item) => item.platform === platform)
                  return (
                    <span key={platform} className="inline-flex items-center gap-1 rounded-full border border-border px-2 py-1 text-[11px]">
                      {platformLabel(platform)}
                      {target ? <SocialTargetChip status={target.status} /> : null}
                    </span>
                  )
                })}
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                <span>
                  {post.status === "scheduled" && post.scheduledFor
                    ? `Scheduled for ${new Date(post.scheduledFor).toLocaleString()}`
                    : post.postedAt
                      ? `Posted ${new Date(post.postedAt).toLocaleString()}`
                      : `Updated ${new Date(post.updatedAt).toLocaleString()}`}
                </span>
                {post.creditsCharged > 0 ? (
                  <span>
                    {post.creditsCharged.toLocaleString()} credits{post.refunded ? " · refunded" : ""}
                  </span>
                ) : null}
                {post.permalink ? (
                  <a href={post.permalink} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">
                    Open post <ExternalLink className="size-3" />
                  </a>
                ) : null}
              </div>

              {post.error ? <p className="mt-2 break-words text-xs text-destructive">{post.error}</p> : null}

              <div className="mt-3 flex flex-wrap gap-2">
                {post.status === "draft" && onEdit ? (
                  <Button variant="outline" size="sm" onClick={() => onEdit(post)} disabled={busy}>
                    Edit draft
                  </Button>
                ) : null}
                {canCancel(post) ? (
                  <Button variant="outline" size="sm" onClick={() => void onCancel(post)} disabled={busy}>
                    <Trash2 className="size-3.5" /> Cancel
                  </Button>
                ) : null}
                {post.status === "error" && !post.refunded && onRetry ? (
                  <Button variant="outline" size="sm" onClick={() => void onRetry(post)} disabled={busy}>
                    <RotateCcw className="size-3.5" /> Retry
                  </Button>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  )
}
