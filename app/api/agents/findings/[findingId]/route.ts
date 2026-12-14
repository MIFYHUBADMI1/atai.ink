import { z } from "zod"
import { requireUser } from "@/lib/auth/session"
import { tryConsumeRateLimit } from "@/lib/auth/rate-limit"
import { fail, handleRouteError, ok } from "@/lib/api/respond"
import { updateFindingStatus } from "@/lib/agents/findings"
import { isAgentFindingStatus } from "@/lib/agents/validation"

const PatchSchema = z
  .object({
    status: z.string().min(1).max(40),
    note: z.string().max(500).optional(),
  })
  .strip()

export async function PATCH(req: Request, { params }: { params: Promise<{ findingId: string }> }) {
  try {
    const user = await requireUser()
    await tryConsumeRateLimit({
      action: "agents_findings_update",
      identifier: user.id,
      limit: 60,
      windowMs: 60 * 60 * 1000,
      message: "Too many finding changes. Try again shortly.",
    })
    const parsed = PatchSchema.safeParse(await req.json().catch(() => null))
    if (!parsed.success || !isAgentFindingStatus(parsed.data.status)) {
      return fail("VALIDATION", "Choose a valid finding status.", 422)
    }
    const { findingId } = await params
    const finding = await updateFindingStatus({
      userId: user.id,
      findingId,
      status: parsed.data.status,
      ...(parsed.data.note ? { note: parsed.data.note } : {}),
    })
    if (!finding) return fail("NOT_FOUND", "We couldn't find that finding.", 404)
    return ok(finding)
  } catch (error) {
    return handleRouteError("api.agents.findings.update", error)
  }
}
