import "server-only"

export const maxDuration = 60

import { requireAdmin } from "@/lib/auth/session"
import { handleRouteError, ok } from "@/lib/api/respond"
import { socialPostsCol, socialWorkspacesCol } from "@/lib/db/collections"

export async function GET() {
  try {
    await requireAdmin()
    const workspaces = await (await socialWorkspacesCol()).find({}).toArray()
    const posts = await (await socialPostsCol()).find({}).sort({ updatedAt: -1 }).limit(500).toArray()

    const workspaceStatus: Record<string, number> = {}
    const surface: Record<string, number> = {}
    let lastSync: number | undefined
    for (const workspace of workspaces) {
      workspaceStatus[workspace.status] = (workspaceStatus[workspace.status] ?? 0) + 1
      surface[workspace.ownerType] = (surface[workspace.ownerType] ?? 0) + 1
      if (workspace.lastSyncedAt && (!lastSync || workspace.lastSyncedAt > lastSync)) lastSync = workspace.lastSyncedAt
    }

    const postStatus: Record<string, number> = {}
    for (const post of posts) postStatus[post.status] = (postStatus[post.status] ?? 0) + 1
    const recentErrors = posts
      .filter((post) => post.status === "error")
      .slice(0, 20)
      .map((post) => ({
        id: post.id,
        workspaceId: post.workspaceId,
        platforms: post.platforms,
        error: post.lastError,
        updatedAt: post.updatedAt,
      }))

    return ok({
      workspaces: workspaces.length,
      workspaceStatus,
      surface,
      posts: posts.length,
      postStatus,
      lastSync,
      recentErrors,
    })
  } catch (error) {
    return handleRouteError("api.admin.social.overview", error)
  }
}
