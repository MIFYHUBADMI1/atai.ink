import "server-only"

import { z } from "zod"

import { fail, handleRouteError, ok } from "@/lib/api/respond"
import { requireUser } from "@/lib/auth/session"
import { actorOf, requireWorkspace } from "@/lib/business/http"
import { BuilderProviderError } from "@/lib/connected-business/builders/providers"
import { createImplementationTask } from "@/lib/connected-business/builders/service"

const BodySchema = z.object({ priorityIndex: z.number().int().min(0).max(20).optional() }).strip()

export async function POST(
  req: Request,
  { params }: { params: Promise<{ businessId: string; connectionId: string }> },
) {
  try {
    const user = await requireUser()
    await requireWorkspace(user.id, "write")
    const { businessId, connectionId } = await params
    const parsed = BodySchema.safeParse(await req.json().catch(() => ({})))
    if (!parsed.success) return fail("VALIDATION", "Choose a valid priority.", 422)
    const task = await createImplementationTask({
      businessId,
      connectionId,
      actor: actorOf(user),
      ...(parsed.data.priorityIndex !== undefined ? { priorityIndex: parsed.data.priorityIndex } : {}),
    })
    return ok({ task })
  } catch (error) {
    if (error instanceof BuilderProviderError) return fail(error.code, error.message, error.status)
    return handleRouteError("api.businesses.builders.tasks.post", error)
  }
}
