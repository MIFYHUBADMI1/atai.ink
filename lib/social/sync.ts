import "server-only"

import { socialPostsCol, socialWorkspacesCol } from "@/lib/db/collections"
import { logger } from "@/lib/logging/logger"
import { refundSocialPostCredits } from "./credits"
import { deleteSocialWorkspaceForOwner } from "./deletion"
import { reconcileSocialPost } from "./service"
import type { SocialPostStatus } from "@/lib/types/social"

const ACTIVE_STATUSES: SocialPostStatus[] = ["queued", "scheduled", "processing", "retrying", "review"]

export interface SocialStatusSyncResult {
  checked: number
  updated: number
  failed: number
  workspacesRetried: number
  refundsRetried: number
}

export async function processSocialStatusSync({ limit = 25 }: { limit?: number } = {}): Promise<SocialStatusSyncResult> {
  const safeLimit = Math.min(100, Math.max(1, limit))
  const posts = await (await socialPostsCol())
    .find({
      $or: [{ status: { $in: ACTIVE_STATUSES } }, { reconcileState: "pending" }],
    })
    .sort({ updatedAt: 1 })
    .limit(safeLimit)
    .toArray()

  let updated = 0
  let failed = 0
  for (const post of posts) {
    try {
      const next = await reconcileSocialPost(post)
      if (next.updatedAt !== post.updatedAt || next.status !== post.status) updated += 1
    } catch (error) {
      failed += 1
      logger.warn("social.sync", "status reconciliation failed", {
        postId: post.id,
        message: error instanceof Error ? error.message : String(error),
      })
    }
  }

  const unrefunded = await (await socialPostsCol())
    .find({
      status: { $in: ["error", "cancelled"] },
      creditsCharged: { $gt: 0 },
      refundedAt: { $exists: false },
    })
    .limit(10)
    .toArray()
  let refundsRetried = 0
  for (const post of unrefunded) {
    const refunded = await refundSocialPostCredits({
      userId: post.creditUserId,
      projectId: post.projectId,
      postId: post.id,
      amount: post.creditsCharged,
    })
    if (refunded) {
      await (await socialPostsCol()).updateOne({ id: post.id }, { $set: { refundedAt: Date.now() } })
      refundsRetried += 1
    }
  }

  const pending = await (await socialWorkspacesCol()).find({ status: "delete_pending" }).limit(5).toArray()
  let workspacesRetried = 0
  for (const workspace of pending) {
    try {
      await deleteSocialWorkspaceForOwner({ ownerType: workspace.ownerType, ownerId: workspace.ownerId })
      workspacesRetried += 1
    } catch (error) {
      failed += 1
      logger.warn("social.sync", "workspace deletion retry failed", {
        workspaceId: workspace.id,
        message: error instanceof Error ? error.message : String(error),
      })
    }
  }

  return { checked: posts.length, updated, failed, workspacesRetried, refundsRetried }
}
