import "server-only"

import { withAiProtection } from "@/lib/api/ai-protection"
import { handleRouteError } from "@/lib/api/respond"
import { requireUser } from "@/lib/auth/session"
import { actorOf, requireWorkspace } from "@/lib/business/http"
import { resolveBusinessAnchorProject } from "@/lib/connected-business/anchor"
import {
  deleteMarketStudioResponse,
  getMarketStudioResponse,
  postMarketStudioResponse,
} from "@/lib/marketing/studio/api"

export const maxDuration = 60

/** Connected-business Studio. Reuses the project Studio handlers on the anchor project. */
export async function GET(req: Request, { params }: { params: Promise<{ businessId: string }> }) {
  try {
    const user = await requireUser()
    await requireWorkspace(user.id, "read")
    const { businessId } = await params
    const { project } = await resolveBusinessAnchorProject({
      businessId,
      actor: actorOf(user),
      permission: "growth.read",
    })
    return await getMarketStudioResponse({ userId: user.id, projectId: project.id, request: req })
  } catch (e) {
    return handleRouteError("businesses.content_studio.get", e)
  }
}

export const POST = withAiProtection("studio", post)

async function post(req: Request, { params }: { params: Promise<{ businessId: string }> }) {
  try {
    const user = await requireUser()
    await requireWorkspace(user.id, "write")
    const { businessId } = await params
    const { project, ownerId } = await resolveBusinessAnchorProject({
      businessId,
      actor: actorOf(user),
      permission: "growth.publish",
    })
    return await postMarketStudioResponse({
      userId: user.id,
      projectId: project.id,
      planOwnerId: ownerId,
      request: req,
    })
  } catch (e) {
    return handleRouteError("businesses.content_studio.post", e)
  }
}

export async function DELETE(req: Request, { params }: { params: Promise<{ businessId: string }> }) {
  try {
    const user = await requireUser()
    await requireWorkspace(user.id, "write")
    const { businessId } = await params
    const { project } = await resolveBusinessAnchorProject({
      businessId,
      actor: actorOf(user),
      permission: "growth.publish",
    })
    return await deleteMarketStudioResponse({ userId: user.id, projectId: project.id, request: req })
  } catch (e) {
    return handleRouteError("businesses.content_studio.delete", e)
  }
}
