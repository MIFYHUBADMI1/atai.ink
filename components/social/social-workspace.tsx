"use client"

import { useCallback, useEffect, useState } from "react"
import { RefreshCw, Share2 } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { SectionCard } from "@/components/connected-business/page-ui"
import type { SocialDraftView, SocialPostView, SocialWorkspaceSnapshot } from "@/lib/types/social"
import { SocialAccounts } from "./social-accounts"
import { SocialComposer } from "./social-composer"
import { SocialPostList } from "./social-post-list"

function replacePost(posts: SocialPostView[], post: SocialPostView): SocialPostView[] {
  const index = posts.findIndex((item) => item.id === post.id)
  if (index < 0) return [post, ...posts]
  const next = [...posts]
  next[index] = post
  return next
}

export function SocialWorkspace({
  apiBase,
  surface,
  projectName,
  initialSnapshot,
}: {
  apiBase: string
  surface: "business" | "project"
  projectName: string
  initialSnapshot: SocialWorkspaceSnapshot
}) {
  const [snapshot, setSnapshot] = useState(initialSnapshot)
  const [drafts, setDrafts] = useState<SocialDraftView[]>([])
  const [busy, setBusy] = useState(false)
  const [editPost, setEditPost] = useState<SocialPostView | null>(null)
  const [refreshedAt, setRefreshedAt] = useState<number | null>(null)

  const refresh = useCallback(async () => {
    if (!snapshot.configured || !snapshot.enabled) return
    setBusy(true)
    try {
      const response = await fetch(`${apiBase}/sync`, { method: "POST" })
      const json = (await response.json()) as {
        ok?: boolean
        data?: SocialWorkspaceSnapshot
        error?: { message?: string }
      }
      if (!response.ok || !json.ok || !json.data) throw new Error(json.error?.message ?? "Could not refresh social accounts.")
      setSnapshot(json.data)
      setRefreshedAt(Date.now())
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not refresh social accounts.")
    } finally {
      setBusy(false)
    }
  }, [apiBase, snapshot.configured, snapshot.enabled])

  useEffect(() => {
    if (!snapshot.enabled) return
    let cancelled = false
    void (async () => {
      try {
        const response = await fetch(`${apiBase}/drafts`)
        const json = (await response.json()) as { ok?: boolean; data?: { drafts?: SocialDraftView[] } }
        if (!cancelled && response.ok && json.ok) setDrafts(json.data?.drafts ?? [])
      } catch {
        /* Draft picker is optional; the composer still works without it. */
      }
    })()
    return () => {
      cancelled = true
    }
  }, [apiBase, snapshot.enabled])

  async function cancel(post: SocialPostView) {
    setBusy(true)
    try {
      const response = await fetch(`${apiBase}/posts/${post.id}`, { method: "DELETE" })
      const json = (await response.json()) as { ok?: boolean; data?: { post?: SocialPostView }; error?: { message?: string } }
      if (!response.ok || !json.ok || !json.data?.post) throw new Error(json.error?.message ?? "Could not cancel the post.")
      setSnapshot((current) => ({ ...current, posts: replacePost(current.posts, json.data!.post!) }))
      toast.success("Post cancelled.")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not cancel the post.")
    } finally {
      setBusy(false)
    }
  }

  async function retry(post: SocialPostView) {
    setBusy(true)
    try {
      const response = await fetch(`${apiBase}/posts/${post.id}/retry`, { method: "POST" })
      const json = (await response.json()) as { ok?: boolean; data?: { post?: SocialPostView }; error?: { message?: string } }
      if (!response.ok || !json.ok || !json.data?.post) throw new Error(json.error?.message ?? "Could not retry the post.")
      setSnapshot((current) => ({ ...current, posts: replacePost(current.posts, json.data!.post!) }))
      toast.success("Post retried.")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not retry the post.")
    } finally {
      setBusy(false)
    }
  }

  const ownerLabel = surface === "business" ? "this business" : projectName

  return (
    <div className="flex flex-col gap-6">
      {snapshot.providerStatus === "failed" ? (
        <SectionCard
          icon={Share2}
          title="The social connection needs reconnecting"
          description="bundle.social removed this workspace, or Atai is still removing it. Connect an account below to create a new one; your post history stays in Atai."
        >
          <p className="text-sm leading-6 text-muted-foreground">
            Nothing is published until you confirm it again.
          </p>
        </SectionCard>
      ) : null}

      {!snapshot.planIncluded ? (
        <SectionCard
          icon={Share2}
          title="Social publishing is not included on this plan"
          description={snapshot.planMessage ?? "Upgrade to connect accounts and publish."}
          actions={
            <a href="/settings/billing" className="text-xs font-medium text-primary underline-offset-4 hover:underline">
              See plans
            </a>
          }
        >
          <p className="text-sm leading-6 text-muted-foreground">
            Existing accounts stay visible and can still be disconnected. Nothing is published without an active plan.
          </p>
        </SectionCard>
      ) : null}

      <SocialAccounts
        apiBase={apiBase}
        accounts={snapshot.accounts}
        planIncluded={snapshot.planIncluded}
        busy={busy}
        onRefresh={refresh}
      />

      {snapshot.planIncluded ? (
        <SocialComposer
          apiBase={apiBase}
          accounts={snapshot.accounts}
          drafts={drafts}
          cost={snapshot.cost}
          planIncluded={snapshot.planIncluded}
          busy={busy}
          businessName={projectName}
          editPost={editPost}
          onCreated={(post) => {
            setSnapshot((current) => ({ ...current, posts: replacePost(current.posts, post) }))
            setEditPost(null)
          }}
        />
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          {refreshedAt
            ? `Checked ${new Date(refreshedAt).toLocaleTimeString()}`
            : `Ready to publish for ${ownerLabel}.`}
        </p>
        <Button variant="outline" size="sm" onClick={() => void refresh()} loading={busy}>
          <RefreshCw className="size-3.5" /> Refresh
        </Button>
      </div>

      <SocialPostList
        posts={snapshot.posts}
        busy={busy}
        onCancel={cancel}
        onRetry={snapshot.planIncluded ? retry : undefined}
        onEdit={snapshot.planIncluded ? setEditPost : undefined}
      />
    </div>
  )
}
