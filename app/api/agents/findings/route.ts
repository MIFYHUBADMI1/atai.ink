import { requireUser } from "@/lib/auth/session"
import { handleRouteError, ok } from "@/lib/api/respond"
import { listFindings } from "@/lib/agents/findings"
import { isAgentFindingCategory, isAgentFindingStatus } from "@/lib/agents/validation"

export async function GET(req: Request) {
  try {
    const user = await requireUser()
    const url = new URL(req.url)
    const projectId = url.searchParams.get("projectId") ?? undefined
    const statusParam = url.searchParams.get("status") ?? "open"
    const categoryParam = url.searchParams.get("category") ?? undefined
    const limit = Number(url.searchParams.get("limit") ?? 40)
    return ok({
      findings: await listFindings(user.id, {
        ...(projectId ? { projectId } : {}),
        status: isAgentFindingStatus(statusParam) ? statusParam : "open",
        ...(isAgentFindingCategory(categoryParam) ? { category: categoryParam } : {}),
        limit: Number.isFinite(limit) ? limit : 40,
      }),
    })
  } catch (error) {
    return handleRouteError("api.agents.findings", error)
  }
}
