import "server-only"

import { after } from "next/server"
import { z } from "zod"
import { requireUser } from "@/lib/auth/session"
import { tryConsumeRateLimit } from "@/lib/auth/rate-limit"
import { fail, handleRouteError, ok } from "@/lib/api/respond"
import { deleteAgent, getAgentDetailView, runAgentSweep, updateAgent } from "@/lib/agents/service"

const PatchSchema = z
  .object({
    status: z.enum(["active", "paused"]).optional(),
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

export async function GET(_req: Request, { params }: { params: Promise<{ agentId: string }> }) {
  try {
    const user = await requireUser()
    after(() => runAgentSweep({ limit: 2 }))
    const { agentId } = await params
    const detail = await getAgentDetailView(user.id, agentId)
    if (!detail) return fail("NOT_FOUND", "We couldn't find that agent.", 404)
    // A locked plan must not receive the rows; the page renders a sealed cover.
    if (detail.planDenied) return fail("PLAN_LIMIT", detail.planDenied, 402)
    return ok(detail)
  } catch (error) {
    return handleRouteError("api.agents.detail", error)
  }
}

export async function PATCH(req: Request, { params }: { params: Promise<{ agentId: string }> }) {
  try {
    const user = await requireUser()
    await tryConsumeRateLimit({
      action: "agents_update",
      identifier: user.id,
      limit: 60,
      windowMs: 60 * 60 * 1000,
    })
    const parsed = PatchSchema.safeParse(await req.json().catch(() => null))
    if (!parsed.success) return fail("VALIDATION", "Check the agent details and try again.", 422)
    if (
      parsed.data.status === undefined &&
      parsed.data.schedule === undefined &&
      parsed.data.intervalHours === undefined &&
      parsed.data.notifyByEmail === undefined &&
      parsed.data.name === undefined &&
      parsed.data.objective === undefined &&
      parsed.data.budget === undefined
    ) {
      return fail("VALIDATION", "No agent changes provided.", 422)
    }
    const { agentId } = await params
    return ok(
      await updateAgent({
        userId: user.id,
        agentId,
        ...(parsed.data.status ? { status: parsed.data.status } : {}),
        ...(parsed.data.schedule ? { schedule: parsed.data.schedule } : {}),
        ...(parsed.data.intervalHours !== undefined ? { intervalHours: parsed.data.intervalHours } : {}),
        ...(parsed.data.notifyByEmail !== undefined ? { notifyByEmail: parsed.data.notifyByEmail } : {}),
        ...(parsed.data.name !== undefined ? { name: parsed.data.name } : {}),
        ...(parsed.data.objective !== undefined ? { objective: parsed.data.objective } : {}),
        ...(parsed.data.budget !== undefined ? { budget: parsed.data.budget } : {}),
      }),
    )
  } catch (error) {
    return handleRouteError("api.agents.update", error)
  }
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ agentId: string }> }) {
  try {
    const user = await requireUser()
    await tryConsumeRateLimit({
      action: "agents_delete",
      identifier: user.id,
      limit: 20,
      windowMs: 60 * 60 * 1000,
    })
    const { agentId } = await params
    await deleteAgent(user.id, agentId)
    return ok({ deleted: true })
  } catch (error) {
    return handleRouteError("api.agents.delete", error)
  }
}
