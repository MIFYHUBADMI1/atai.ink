import "server-only"

import { socialAccountsCol, socialPostsCol, socialWorkspacesCol } from "@/lib/db/collections"
import { logger } from "@/lib/logging/logger"
import { applyProviderPostToStoredPost, syncAccountsForWorkspace } from "./service"
import type { BundleSocialEvent } from "./webhook"
import { eventProviderPost, eventTeamId } from "./webhook"

export interface BundleSocialEffectResult {
  handled: boolean
  reason?: string
  postId?: string
}

export async function applyBundleSocialEvent(event: BundleSocialEvent): Promise<BundleSocialEffectResult> {
  const teamId = eventTeamId(event)
  if (!teamId) return { handled: false, reason: "missing_team" }

  const workspace = await (await socialWorkspacesCol()).findOne({ bundleTeamId: teamId })
  if (!workspace) return { handled: false, reason: "unknown_team" }

  if (event.type === "team.deleted") {
    await (await socialWorkspacesCol()).updateOne(
      { id: workspace.id },
      {
        $set: {
          status: "failed",
          lastError: "The bundle.social team was deleted. Reconnect to create a new one.",
          updatedAt: Date.now(),
        },
      },
    )
    const workspaceId = workspace.workspaceId || workspace.id
    await (await socialAccountsCol()).updateMany(
      { workspaceId },
      { $set: { status: "disconnected", updatedAt: Date.now() } },
    )
    await (await socialPostsCol()).updateMany(
      { workspaceId, status: { $in: ["queued", "scheduled", "processing", "retrying", "review"] } },
      {
        $set: {
          status: "needs_attention",
          lastError: "The social workspace was removed by the provider.",
          reconcileState: "settled",
          updatedAt: Date.now(),
        },
      },
    )
    return { handled: true }
  }

  if (event.type.startsWith("social-account.") || event.type === "team.updated" || event.type === "team.created") {
    await syncAccountsForWorkspace(workspace)
    return { handled: true }
  }

  if (!event.type.startsWith("post.")) return { handled: false, reason: "unknown_type" }

  const providerPost = eventProviderPost(event)
  if (!providerPost) return { handled: false, reason: "missing_post" }

  const bundlePostId =
    typeof providerPost.postId === "string"
      ? providerPost.postId
      : typeof providerPost.id === "string"
        ? providerPost.id
        : undefined
  const referenceKey =
    typeof providerPost.referenceKey === "string"
      ? providerPost.referenceKey
      : typeof providerPost.reference_key === "string"
        ? providerPost.reference_key
        : undefined

  if (!bundlePostId && !referenceKey) return { handled: false, reason: "missing_post_id" }

  const col = await socialPostsCol()
  const workspaceId = workspace.workspaceId || workspace.id
  let post = bundlePostId ? await col.findOne({ workspaceId, bundlePostId }) : null
  if (!post && referenceKey) post = await col.findOne({ workspaceId, referenceKey })
  if (!post) {
    logger.info("social.webhook", "post not found for event", { eventType: event.type, teamId })
    return { handled: false, reason: "unknown_post" }
  }

  if (event.type === "post.externally-deleted") {
    await (await socialPostsCol()).updateOne(
      { id: post.id },
      {
        $set: {
          status: "needs_attention",
          lastError: "The post was deleted on the social platform.",
          reconcileState: "settled",
          updatedAt: Date.now(),
        },
      },
    )
    return { handled: true, postId: post.id }
  }

  if (bundlePostId) {
    await applyProviderPostToStoredPost(post.id, { ...providerPost, id: bundlePostId })
  } else {
    const { id: _platformPostId, ...rest } = providerPost
    void _platformPostId
    await applyProviderPostToStoredPost(post.id, rest)
  }
  return { handled: true, postId: post.id }
}
