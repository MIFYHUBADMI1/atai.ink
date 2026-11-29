import "server-only"

import { z } from "zod"

import { fail, handleRouteError, ok } from "@/lib/api/respond"
import { requireUser } from "@/lib/auth/session"
import { actorOf, requireWorkspace } from "@/lib/business/http"
import { BuilderProviderError } from "@/lib/connected-business/builders/providers"
import { followUpImplementationTask } from "@/lib/connected-business/builders/service"

const BodySchema = z.object({ prompt: z.string().min(1).max(8_000) }).strip()

export async function POST(req: Request, { params }: { params: Promise<{ businessId: string; taskId: string }> }) {
  try {
    const user = await requireUser()
    await requireWorkspace(user.id, "write")
    const { businessId, taskId } = await params
    const parsed = BodySchema.safeParse(await req.json().catch(() => ({})))
    if (!parsed.success) return fail("VALIDATION", "Write the follow-up instruction first.", 422)
    return ok({
      task: await followUpImplementationTask({
        businessId,
        taskId,
        actor: actorOf(user),
        prompt: parsed.data.prompt,
      }),
    })
  } catch (error) {
    if (error instanceof BuilderProviderError) return fail(error.code, error.message, error.status)
    return handleRouteError("api.businesses.builders.tasks.followUp", error)
  }
}
