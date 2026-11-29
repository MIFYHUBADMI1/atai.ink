import "server-only"

import { requireAdmin } from "@/lib/auth/session"
import { handleRouteError, ok } from "@/lib/api/respond"
import { implementationTasksCol } from "@/lib/db/collections"

/** Admin audit: every prompt Atai generated, newest first. Never returns credentials. */
export async function GET(req: Request) {
  try {
    await requireAdmin()
    const url = new URL(req.url)
    const limit = Math.min(100, Math.max(1, Number(url.searchParams.get("limit") ?? 50) || 50))
    const page = Math.max(0, Number(url.searchParams.get("page") ?? 0) || 0)
    const col = await implementationTasksCol()
    const [tasks, total] = await Promise.all([
      col.find({}).sort({ createdAt: -1 }).skip(page * limit).limit(limit).toArray(),
      col.countDocuments({}),
    ])
    return ok({
      total,
      page,
      limit,
      prompts: tasks.map((task) => ({
        id: task.id,
        businessId: task.businessId,
        provider: task.provider,
        title: task.title,
        priority: task.priority,
        status: task.status,
        approvalStatus: task.approvalStatus,
        createdAt: task.createdAt,
        prompt: task.implementationPrompt,
      })),
    })
  } catch (error) {
    return handleRouteError("api.admin.builders.prompts", error)
  }
}
