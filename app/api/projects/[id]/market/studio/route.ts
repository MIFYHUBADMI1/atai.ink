import "server-only"

import { fail, handleRouteError } from "@/lib/api/respond"
import { withAiProtection } from "@/lib/api/ai-protection"
import { requireUser } from "@/lib/auth/session"
import {
  deleteMarketStudioResponse,
  getMarketStudioResponse,
  postMarketStudioResponse,
} from "@/lib/marketing/studio/api"
import { checkProjectOwnership } from "@/lib/runtime/ownership"

/**
 * Market & Grow AI studio endpoint.
 *
 * Session-authenticated + ownership-gated. Generation runs through the project
 * runtime (the project's API key when one exists) and is billed by the central
 * runtime metering path. GET is free; POST generate/poll and DELETE only touch
 * this project's own assets.
 *
 * The business surface calls the same handlers through
 * `/api/businesses/[businessId]/content-studio` after resolving its anchor
 * project, so there is one Studio implementation, not two.
 */

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser()
    const { id } = await params
    const ownership = await checkProjectOwnership(user.id, id)
    if (!ownership.ok) return fail("UNAUTHORIZED_PROJECT_ACCESS", "We couldn't find this project.", 404)
    return await getMarketStudioResponse({ userId: user.id, projectId: id, request: req })
  } catch (e) {
    return handleRouteError("api.projects.market.studio.get", e)
  }
}

export const POST = withAiProtection("studio", post)

async function post(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser()
    const { id } = await params
    const ownership = await checkProjectOwnership(user.id, id)
    if (!ownership.ok) return fail("UNAUTHORIZED_PROJECT_ACCESS", "We couldn't find this project.", 404)
    return await postMarketStudioResponse({
      userId: user.id,
      projectId: id,
      planOwnerId: user.id,
      request: req,
    })
  } catch (e) {
    return handleRouteError("api.projects.market.studio.post", e)
  }
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser()
    const { id } = await params
    const ownership = await checkProjectOwnership(user.id, id)
    if (!ownership.ok) return fail("UNAUTHORIZED_PROJECT_ACCESS", "We couldn't find this project.", 404)
    return await deleteMarketStudioResponse({ userId: user.id, projectId: id, request: req })
  } catch (e) {
    return handleRouteError("api.projects.market.studio.delete", e)
  }
}
