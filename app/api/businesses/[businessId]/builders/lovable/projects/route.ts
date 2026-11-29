import "server-only"

import { z } from "zod"
import { handleRouteError, ok } from "@/lib/api/respond"
import { requireUser } from "@/lib/auth/session"
import { actorOf, requireWorkspace } from "@/lib/business/http"
import { listLovableProjects, selectLovableProject } from "@/lib/connected-business/builders/lovable"

export async function GET(_req: Request, { params }: { params: Promise<{ businessId: string }> }) {
  try {
    const user = await requireUser()
    await requireWorkspace(user.id, "read")
    const { businessId } = await params
    return ok({ projects: await listLovableProjects({ businessId, actor: actorOf(user) }) })
  } catch (error) {
    return handleRouteError("api.businesses.builders.lovable.projects", error)
  }
}

const SelectSchema = z.object({
  projectId: z.string().trim().min(1).max(200),
  projectName: z.string().trim().max(200).optional(),
  workspaceId: z.string().trim().max(200).optional(),
})

export async function PATCH(req: Request, { params }: { params: Promise<{ businessId: string }> }) {
  try {
    const user = await requireUser()
    await requireWorkspace(user.id, "write")
    const { businessId } = await params
    const parsed = SelectSchema.safeParse(await req.json().catch(() => null))
    if (!parsed.success) return Response.json({ error: "Invalid project selection." }, { status: 422 })
    await selectLovableProject({ businessId, actor: actorOf(user), ...parsed.data })
    return ok({ selected: true })
  } catch (error) {
    return handleRouteError("api.businesses.builders.lovable.projects", error)
  }
}
