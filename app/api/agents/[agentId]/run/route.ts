import "server-only"

import { after } from "next/server"
import { requireUser } from "@/lib/auth/session"
import { tryConsumeRateLimit } from "@/lib/auth/rate-limit"
import { fail, failInsufficientCredits, handleRouteError, ok } from "@/lib/api/respond"
import {
  AgentBudgetError,
  AgentCreditError,
  enqueueAgentRun,
  processAgentRuns,
} from "@/lib/agents/service"
import { toRunView } from "@/lib/agents/views"

export const maxDuration = 300

export async function POST(_req: Request, { params }: { params: Promise<{ agentId: string }> }) {
  try {
    const user = await requireUser()
    await tryConsumeRateLimit({
      action: "agents_run",
      identifier: user.id,
      limit: 30,
      windowMs: 60 * 60 * 1000,
      message: "You have run agents a lot recently. Try again later.",
    })
    const { agentId } = await params
    const run = await enqueueAgentRun({ userId: user.id, agentId, source: "manual" })
    after(() => processAgentRuns({ limit: 1 }))
    return ok(toRunView(run))
  } catch (error) {
    if (error instanceof AgentCreditError) {
      return failInsufficientCredits({
        required: error.required,
        available: error.available,
        message: error.message,
        meta: { step: "agent_run" },
      })
    }
    if (error instanceof AgentBudgetError) {
      return fail("VALIDATION", error.message, 409)
    }
    return handleRouteError("api.agents.run", error)
  }
}
