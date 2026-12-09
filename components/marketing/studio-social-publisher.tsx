"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { RefreshCw, Share2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { SocialAccounts } from "@/components/social/social-accounts"
import { SocialComposer } from "@/components/social/social-composer"
import { socialCaptionForContent, socialMediaUrlsForContent, type StudioSocialContent } from "@/lib/marketing/studio/social-content"
import type { SocialDraftView, SocialWorkspaceSnapshot } from "@/lib/types/social"

type StudioContent = StudioSocialContent & { id: string; kind: string }

/**
 * The bridge between a Studio creation and the social accounts that can post
 * it. The composer is the same one the Social surface uses; only the caption,
 * media note and content id are preset, so destinations and settings stay in
 * one place.
 */
export function StudioSocialPublisher({
  projectId,
  projectName,
  content,
  apiBase,
  socialHref,
}: {
  projectId: string
  projectName: string
  content: StudioContent
  /** Business workspaces pass their business-addressed social API. */
  apiBase?: string
  socialHref?: string
}) {
  const resolvedApiBase = apiBase ?? `/api/projects/${encodeURIComponent(projectId)}/social`
  const resolvedSocialHref = socialHref ?? `/project/${projectId}/social`
  const [snapshot, setSnapshot] = useState<SocialWorkspaceSnapshot | null>(null)
  const [drafts, setDrafts] = useState<SocialDraftView[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setBusy(true)
    setError(null)
    try {
      const response = await fetch(resolvedApiBase, { cache: "no-store" })
      const json = (await response.json()) as {
        ok?: boolean
        data?: SocialWorkspaceSnapshot
        error?: { message?: string }
      }
      if (!response.ok || !json.ok || !json.data) throw new Error(json.error?.message ?? "Could not load social accounts.")
      setSnapshot(json.data)
      if (json.data.enabled) {
        const draftsResponse = await fetch(`${resolvedApiBase}/drafts`, { cache: "no-store" })
        const draftsJson = (await draftsResponse.json().catch(() => null)) as {
          ok?: boolean
          data?: { drafts?: SocialDraftView[] }
        } | null
        if (draftsResponse.ok && draftsJson?.ok) setDrafts(draftsJson.data?.drafts ?? [])
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load social accounts.")
    } finally {
      setBusy(false)
    }
  }, [resolvedApiBase])

  useEffect(() => {
    void load()
  }, [load])

  const refresh = useCallback(async () => {
    setBusy(true)
    try {
      const response = await fetch(`${resolvedApiBase}/sync`, { method: "POST" })
      const json = (await response.json()) as {
        ok?: boolean
        data?: SocialWorkspaceSnapshot
        error?: { message?: string }
      }
      if (!response.ok || !json.ok || !json.data) throw new Error(json.error?.message ?? "Could not refresh social accounts.")
      setSnapshot(json.data)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not refresh social accounts.")
    } finally {
      setBusy(false)
    }
  }, [resolvedApiBase])

  if (content.kind === "voice") return null

  const inlineImage = content.media?.kind === "image" && Boolean(content.media.dataUrl)
  const videoUrl = content.media?.kind === "video" ? socialMediaUrlsForContent(content)[0] : undefined
  const missingImage = content.kind === "image" && !inlineImage
  const missingVideo = content.kind === "video" && !videoUrl
  const presetNote = inlineImage
    ? "The generated image is attached automatically when you publish or schedule this creation."
    : videoUrl
      ? "The generated video is attached automatically when you publish or schedule this creation."
      : missingImage
        ? "This image was too large to keep on the server. Download it from the result and attach it in Social, or publish the caption without it."
        : missingVideo
          ? "This video is still processing or has no public URL yet. Check the result, then publish when it is ready."
          : undefined

  return (
    <section className="mt-6 border-t border-border pt-5" aria-label="Publish this creation to social">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="flex items-center gap-1.5 text-sm font-medium">
            <Share2 aria-hidden className="size-4 text-primary" /> Publish this creation
          </p>
          <p className="mt-1 max-w-2xl text-xs leading-5 text-muted-foreground">
            Pick the connected accounts, adjust the caption and confirm. Nothing is posted until you press publish.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="sm" onClick={() => void refresh()} loading={busy} disabled={!snapshot?.configured}>
            <RefreshCw className="size-3.5" /> Refresh accounts
          </Button>
          <Link
            href={resolvedSocialHref}
            className="text-xs font-medium text-primary underline-offset-4 hover:underline"
          >
            Open Social
          </Link>
        </div>
      </div>

      {error ? (
        <p className="rounded-xl border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive">{error}</p>
      ) : !snapshot ? (
        <div className="h-24 animate-pulse rounded-xl bg-muted/30" />
      ) : !snapshot.configured ? (
        <p className="rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground">
          Social publishing is not configured on this deployment. Ask support to finish the bundle.social setup.
        </p>
      ) : !snapshot.enabled ? (
        <p className="rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground">
          Social publishing is not open for this account yet.
        </p>
      ) : (
        <div className="flex flex-col gap-5">
          <SocialAccounts
            apiBase={resolvedApiBase}
            accounts={snapshot.accounts}
            planIncluded={snapshot.planIncluded}
            busy={busy}
            onRefresh={refresh}
          />
          {snapshot.planIncluded ? (
            <SocialComposer
              key={content.id}
              apiBase={resolvedApiBase}
              accounts={snapshot.accounts}
              drafts={drafts}
              cost={snapshot.cost}
              planIncluded={snapshot.planIncluded}
              busy={busy}
              businessName={projectName}
              contentId={content.id}
              initialCaption={socialCaptionForContent(content)}
              initialMediaUrls={videoUrl ? [videoUrl] : []}
              presetMediaLabel={inlineImage ? "Generated image from Studio" : videoUrl ? "Generated video from Studio" : undefined}
              presetNote={presetNote}
              onCreated={() => undefined}
            />
          ) : (
            <p className="text-sm text-muted-foreground">
              {snapshot.planMessage ?? "Upgrade to connect accounts and publish."}
            </p>
          )}
        </div>
      )}
    </section>
  )
}
