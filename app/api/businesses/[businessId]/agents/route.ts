import "server-only"

import { after } from "next/server"
import { z } from "zod"

import { fail, handleRouteError, ok } from "@/lib/api/respond"
import { requireUser } from "@/lib/auth/session"
import { tryConsumeRateLimit } from "@/lib/auth/rate-limit"
import { actorOf, requireWorkspace } from "@/lib/business/http"
import { createAgent, getAgentsPageData, runAgentSweep } from "@/lib/agents/service"
import { resolveBusinessAnchorProject } from "@/lib/connected-business/anchor"

const CreateSchema = z
  .object({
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

/**
 * The autonomous agent team for one connected business.
 *
 * The route is business-addressed so the anchor project id never reaches the
 * browser. Agents are owned by the business's owning account, so a teammate
 * sees the team read-only (`canManage: false`) while the owner gets the run,
 * approve and edit controls. Creating an agent is a business change, so it
 * requires `business.manage` — the owner alone.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ businessId: string }> }) {
  try {
    const user = await requireUser()
    await requireWorkspace(user.id, "read")
    const { businessId } = await params
    const { project, ownerId } = await resolveBusinessAnchorProject({
      businessId,
      actor: actorOf(user),
      permission: "business.read",
    })
    after(() => runAgentSweep({ limit: 2 }))
    const data = await getAgentsPageData(ownerId, { projectId: project.id })
    return ok({ ...data, canManage: ownerId === user.id })
  } catch (error) {
    return handleRouteError("api.businesses.agents", error)
  }
}

export async function POST(req: Request, { params }: { params: Promise<{ businessId: string }> }) {
  try {
    const user = await requireUser()
    await requireWorkspace(user.id, "write")
    const { businessId } = await params
    const { project, ownerId } = await resolveBusinessAnchorProject({
      businessId,
      actor: actorOf(user),
      permission: "business.manage",
    })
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
      userId: ownerId,
      projectId: project.id,
      kind: parsed.data.kind,
      ...(parsed.data.schedule ? { schedule: parsed.data.schedule } : {}),
      ...(parsed.data.intervalHours !== undefined ? { intervalHours: parsed.data.intervalHours } : {}),
      ...(parsed.data.notifyByEmail !== undefined ? { notifyByEmail: parsed.data.notifyByEmail } : {}),
      ...(parsed.data.name ? { name: parsed.data.name } : {}),
      ...(parsed.data.objective ? { objective: parsed.data.objective } : {}),
      ...(parsed.data.budget ? { budget: parsed.data.budget } : {}),
    })
    return ok(agent)
  } catch (error) {
    return handleRouteError("api.businesses.agents.create", error)
  }
}
