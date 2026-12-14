import "server-only"

import { ObjectId } from "mongodb"
import { agentActivityCol } from "@/lib/db/collections"
import { cryptoId } from "@/lib/store/id"
import { logger } from "@/lib/logging/logger"
import type { AgentActivityDoc, AgentActivityKind } from "@/lib/types/autonomous-agents"

const ACTIVITY_TTL_MS = 90 * 24 * 60 * 60 * 1000

/** Record one event in the AI team's activity feed. Best-effort: a failed
 * activity write must never fail the run that produced it. */
export async function recordActivity(input: {
  userId: string
  projectId: string
  businessId?: string
  agentId?: string
  kind: AgentActivityKind
  title: string
  detail?: string
  href?: string
  at?: number
}): Promise<void> {
  try {
    const at = input.at ?? Date.now()
    const doc: AgentActivityDoc = {
      _id: new ObjectId(),
      id: `activity_${cryptoId()}`,
      userId: input.userId,
      projectId: input.projectId,
      ...(input.businessId ? { businessId: input.businessId } : {}),
      ...(input.agentId ? { agentId: input.agentId } : {}),
      kind: input.kind,
      title: input.title.slice(0, 200),
      ...(input.detail ? { detail: input.detail.replace(/\s+/g, " ").slice(0, 500) } : {}),
      ...(input.href ? { href: input.href.slice(0, 400) } : {}),
      at,
      expiresAt: at + ACTIVITY_TTL_MS,
    }
    await (await agentActivityCol()).insertOne(doc)
  } catch (error) {
    logger.warn("agents", "activity write failed", {
      userId: input.userId,
      kind: input.kind,
      message: error instanceof Error ? error.message : String(error),
    })
  }
}

export async function listActivity(
  userId: string,
  options: { projectId?: string; limit?: number } = {},
): Promise<AgentActivityDoc[]> {
  const filter: Record<string, unknown> = { userId }
  if (options.projectId) filter.projectId = options.projectId
  return (await (await agentActivityCol())
    .find(filter)
    .sort({ at: -1 })
    .limit(Math.min(100, Math.max(1, options.limit ?? 30)))
    .toArray()) as unknown as AgentActivityDoc[]
}
