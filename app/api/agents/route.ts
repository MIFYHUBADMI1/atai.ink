import "server-only"

import { after } from "next/server"
import { z } from "zod"
import { requireUser } from "@/lib/auth/session"
import { tryConsumeRateLimit } from "@/lib/auth/rate-limit"
import { fail, handleRouteError, ok } from "@/lib/api/respond"
import { createAgent, getAgentsPageData, isAutonomousAgentsEnabled, runAgentSweep } from "@/lib/agents/service"

export const maxDuration = 300

const CreateSchema = z
  .object({
    projectId: z.string().min(1).max(120),
    kind: z.enum(["start", "scout", "optimize", "watch", "brief"]),
    schedule: z.enum(["manual", "hourly", "daily", "weekly", "custom"]).optional(),
    intervalHours: z.number().int().min(1).max(168).optional(),
    notifyByEmail: z.boolean().optional(),
    name: z.string().max(120).optional(),
    objective: z.string().max(2_000).optional(),
    budget: z
      .object({
        maxRunsPerDay: z.number().int().min(1).max(24).optional(),
        maxCreditsPerDay: z.number().int().min(0).max(100_000).optional(),
      })
      .strip()
      .optional(),
  })
  .strip()

export async function GET() {
  try {
    const user = await requireUser()
    if (!isAutonomousAgentsEnabled()) {
      return ok({ agents: [], projects: [], cost: 0, enabled: false, planDenied: null, agentCount: 0 })
    }
    after(() => runAgentSweep({ limit: 2 }))
    return ok(await getAgentsPageData(user.id))
  } catch (error) {
    return handleRouteError("api.agents.list", error)
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireUser()
    await tryConsumeRateLimit({
      action: "agents_create",
      identifier: user.id,
      limit: 20,
      windowMs: 60 * 60 * 1000,
      message: "You have created a lot of agents recently. Try again later.",
    })
    const parsed = CreateSchema.safeParse(await req.json().catch(() => null))
    if (!parsed.success) return fail("VALIDATION", "Check the agent details and try again.", 422)

    const agent = await createAgent({
      userId: user.id,
      projectId: parsed.data.projectId,
      kind: parsed.data.kind,
      ...(parsed.data.schedule ? { schedule: parsed.data.schedule } : {}),
      ...(parsed.data.intervalHours !== undefined ? { intervalHours: parsed.data.intervalHours } : {}),
      ...(parsed.data.notifyByEmail !== undefined ? { notifyByEmail: parsed.data.notifyByEmail } : {}),
      ...(parsed.data.name ? { name: parsed.data.name } : {}),
      ...(parsed.data.objective ? { objective: parsed.data.objective } : {}),
      ...(parsed.data.budget ? { budget: parsed.data.budget } : {}),
    })
    if (agent.schedule !== "manual") {
      after(() => runAgentSweep({ limit: 1 }))
    }
    return ok(agent)
  } catch (error) {
    return handleRouteError("api.agents.create", error)
  }
}
