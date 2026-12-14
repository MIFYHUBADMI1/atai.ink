import { z } from "zod"
import { requireUser } from "@/lib/auth/session"
import { tryConsumeRateLimit } from "@/lib/auth/rate-limit"
import { fail, handleRouteError, ok } from "@/lib/api/respond"
import { getFinding } from "@/lib/agents/findings"
import { listTasks, proposeTask } from "@/lib/agents/tasks"
import { isAgentTaskStatus } from "@/lib/agents/validation"

const PostSchema = z.object({ findingId: z.string().min(1).max(120) }).strip()

export async function GET(req: Request) {
  try {
    const user = await requireUser()
    const url = new URL(req.url)
    const projectId = url.searchParams.get("projectId") ?? undefined
    const statusParam = url.searchParams.get("status") ?? "open"
    const limit = Number(url.searchParams.get("limit") ?? 40)
    return ok({
      tasks: await listTasks(user.id, {
        ...(projectId ? { projectId } : {}),
        status: statusParam === "open" || isAgentTaskStatus(statusParam) ? statusParam : "open",
        limit: Number.isFinite(limit) ? limit : 40,
      }),
    })
  } catch (error) {
    return handleRouteError("api.agents.tasks", error)
  }
}

/** Turn a finding into a proposed task. The founder approves it before anything
 * runs; the agent's Brief report uses the same path internally. */
export async function POST(req: Request) {
  try {
    const user = await requireUser()
    await tryConsumeRateLimit({
      action: "agents_tasks_propose",
      identifier: user.id,
      limit: 30,
      windowMs: 60 * 60 * 1000,
      message: "Too many task proposals. Try again shortly.",
    })
    const parsed = PostSchema.safeParse(await req.json().catch(() => null))
    if (!parsed.success) return fail("VALIDATION", "Choose a finding to turn into a task.", 422)
    const finding = await getFinding(user.id, parsed.data.findingId)
    if (!finding) return fail("NOT_FOUND", "We couldn't find that finding.", 404)
    const { task } = await proposeTask({
      userId: user.id,
      projectId: finding.projectId,
      ...(finding.businessId ? { businessId: finding.businessId } : {}),
      title: finding.title,
      detail: finding.detail,
      priority: finding.severity === "high" ? "high" : finding.severity === "low" ? "low" : "medium",
      sourceAgentId: finding.sourceAgentId,
      sourceAgentKind: finding.sourceAgentKind,
      findingIds: [finding.id],
    })
    return ok(task)
  } catch (error) {
    return handleRouteError("api.agents.tasks.create", error)
  }
}
