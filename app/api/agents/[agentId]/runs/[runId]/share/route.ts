import "server-only"

import { requireUser } from "@/lib/auth/session"
import { tryConsumeRateLimit } from "@/lib/auth/rate-limit"
import { handleRouteError, ok } from "@/lib/api/respond"
import { createReportShare, getReportShare, revokeReportShare } from "@/lib/agents/shares"

type Params = { params: Promise<{ agentId: string; runId: string }> }

export async function GET(_req: Request, { params }: Params) {
  try {
    const user = await requireUser()
    const { agentId, runId } = await params
    return ok({ share: await getReportShare(user.id, agentId, runId) })
  } catch (error) {
    return handleRouteError("api.agents.share.get", error)
  }
}

export async function POST(_req: Request, { params }: Params) {
  try {
    const user = await requireUser()
    await tryConsumeRateLimit({
      action: "agents_share",
      identifier: user.id,
      limit: 20,
      windowMs: 60 * 60 * 1000,
    })
    const { agentId, runId } = await params
    return ok({ share: await createReportShare(user.id, agentId, runId) })
  } catch (error) {
    return handleRouteError("api.agents.share.create", error)
  }
}

export async function DELETE(_req: Request, { params }: Params) {
  try {
    const user = await requireUser()
    const { agentId, runId } = await params
    await revokeReportShare(user.id, agentId, runId)
    return ok({ revoked: true })
  } catch (error) {
    return handleRouteError("api.agents.share.revoke", error)
  }
}
