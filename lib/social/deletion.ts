import "server-only"

import {
  socialAccountsCol,
  socialPostsCol,
  socialUploadsCol,
  socialWorkspacesCol,
} from "@/lib/db/collections"
import { logger } from "@/lib/logging/logger"
import { BundleSocialError, deleteTeam } from "./bundle/client"
import type { SocialOwnerType } from "@/lib/types/social"

/**
 * Remove a social workspace and disconnect its bundle team. Local rows go
 * first; a provider failure leaves the workspace as `delete_pending` so the
 * daily sweep can retry without keeping the founder's data alive.
 */
export async function deleteSocialWorkspaceForOwner(input: {
  ownerType: SocialOwnerType
  ownerId: string
}): Promise<void> {
  const workspaces = await socialWorkspacesCol()
  const workspace = await workspaces.findOne({ ownerType: input.ownerType, ownerId: input.ownerId })
  if (!workspace) return

  const workspaceId = workspace.workspaceId || workspace.id
  await Promise.all([
    (await socialPostsCol()).deleteMany({ workspaceId }),
    (await socialAccountsCol()).deleteMany({ workspaceId }),
    (await socialUploadsCol()).deleteMany({ workspaceId }),
  ])

  if (!workspace.bundleTeamId) {
    await workspaces.deleteOne({ id: workspace.id })
    return
  }

  try {
    await deleteTeam(workspace.bundleTeamId)
    await workspaces.deleteOne({ id: workspace.id })
  } catch (error) {
    if (error instanceof BundleSocialError && error.status === 404) {
      await workspaces.deleteOne({ id: workspace.id })
      return
    }
    const message = error instanceof Error ? error.message : "Could not delete the bundle.social team."
    await workspaces.updateOne(
      { id: workspace.id },
      {
        $set: {
          status: "delete_pending",
          lastError: message,
          updatedAt: Date.now(),
        },
      },
    )
    logger.warn("social.delete", "team deletion deferred", {
      ownerType: input.ownerType,
      ownerId: input.ownerId,
      message,
    })
  }
}
