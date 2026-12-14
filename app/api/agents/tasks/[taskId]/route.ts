import { z } from "zod"
import { requireUser } from "@/lib/auth/session"
import { tryConsumeRateLimit } from "@/lib/auth/rate-limit"
import { fail, handleRouteError, ok } from "@/lib/api/respond"
import {
  approveTask,
  cancelTask,
  completeTask,
  executeTask,
  getTask,
  rejectTask,
} from "@/lib/agents/tasks"

export const maxDuration = 300

const PatchSchema = z
  .object({
    action: z.enum(["approve", "reject", "execute", "complete", "cancel"]),
    note: z.string().max(500).optional(),
  })
  .strip()

export async function GET(_req: Request, { params }: { params: Promise<{ taskId: string }> }) {
  try {
    const user = await requireUser()
    const { taskId } = await params
    const task = await getTask(user.id, taskId)
    if (!task) return fail("NOT_FOUND", "We couldn't find that task.", 404)
    return ok(task)
  } catch (error) {
    return handleRouteError("api.agents.tasks.get", error)
  }
}

export async function PATCH(req: Request, { params }: { params: Promise<{ taskId: string }> }) {
  try {
    const user = await requireUser()
    await tryConsumeRateLimit({
      action: "agents_tasks_decide",
      identifier: user.id,
      limit: 60,
      windowMs: 60 * 60 * 1000,
      message: "Too many task changes. Try again shortly.",
    })
    const parsed = PatchSchema.safeParse(await req.json().catch(() => null))
    if (!parsed.success) return fail("VALIDATION", "Choose what to do with this task.", 422)
    const { taskId } = await params
    const { action, note } = parsed.data
    const task =
      action === "approve"
        ? await approveTask(user.id, taskId, note)
        : action === "reject"
          ? await rejectTask(user.id, taskId, note)
          : action === "execute"
            ? await executeTask(user.id, taskId)
            : action === "complete"
              ? await completeTask(user.id, taskId, note)
              : await cancelTask(user.id, taskId)
    return ok(task)
  } catch (error) {
    return handleRouteError("api.agents.tasks.decide", error)
  }
}
