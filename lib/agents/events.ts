import "server-only"

import { ObjectId } from "mongodb"
import { agentEventsCol } from "@/lib/db/collections"
import { cryptoId } from "@/lib/store/id"
import { logger } from "@/lib/logging/logger"
import type { AgentEventDoc, AgentEventType, AutonomousAgentKind } from "@/lib/types/autonomous-agents"

const EVENT_TTL_MS = 30 * 24 * 60 * 60 * 1000

/** Which agent roles a business event wakes. This is a routing table, not a
 * broadcast: a deployment does not wake the market scout. */
export const EVENT_ROUTES: Record<AgentEventType, readonly AutonomousAgentKind[]> = {
  deployment_completed: ["start", "watch", "brief"],
  seo_audit_completed: ["optimize", "brief"],
  analytics_period_ready: ["watch", "optimize", "brief"],
  conversion_threshold_crossed: ["watch", "brief"],
  site_unavailable: ["watch", "start"],
  business_connection_lost: ["watch", "start"],
  task_completed: ["brief", "optimize"],
  competitor_intelligence_available: ["scout", "brief"],
}

export function routeEventKinds(type: AgentEventType): readonly AutonomousAgentKind[] {
  return EVENT_ROUTES[type] ?? []
}

function dayBucket(at: number): string {
  return new Date(at).toISOString().slice(0, 10)
}

/** A stable key so a retried producer or a duplicated webhook cannot enqueue
 * the same event twice. */
export function eventDedupeKey(type: AgentEventType, projectId: string, at = Date.now()): string {
  return `${type}:${projectId}:${dayBucket(at)}`
}

export async function enqueueAgentEvent(input: {
  userId: string
  projectId: string
  businessId?: string
  type: AgentEventType
  dedupeKey?: string
  payload?: Record<string, unknown>
  at?: number
}): Promise<string | null> {
  const at = input.at ?? Date.now()
  const dedupeKey = input.dedupeKey ?? eventDedupeKey(input.type, input.projectId, at)
  const doc: AgentEventDoc = {
    _id: new ObjectId(),
    id: `agentevent_${cryptoId()}`,
    userId: input.userId,
    projectId: input.projectId,
    ...(input.businessId ? { businessId: input.businessId } : {}),
    type: input.type,
    dedupeKey,
    payload: input.payload ?? {},
    status: "pending",
    createdAt: at,
    expiresAt: at + EVENT_TTL_MS,
  }
  try {
    await (await agentEventsCol()).insertOne(doc)
    return doc.id
  } catch (error) {
    // Duplicate dedupe key is the normal path for a retried producer.
    if (error instanceof Error && /E11000/.test(error.message)) return null
    logger.warn("agents", "event enqueue failed", {
      projectId: input.projectId,
      type: input.type,
      message: error instanceof Error ? error.message : String(error),
    })
    return null
  }
}

/** Claim pending events. The caller enqueues the runs, so this module never
 * imports the service (and never forms an import cycle). */
export async function takePendingEvents(limit = 5): Promise<AgentEventDoc[]> {
  const col = await agentEventsCol()
  const now = Date.now()
  const claimed: AgentEventDoc[] = []
  for (let index = 0; index < Math.min(20, Math.max(1, limit)); index += 1) {
    const event = (await col.findOneAndUpdate(
      { status: "pending" },
      { $set: { status: "dispatched", dispatchedAt: now } },
      { sort: { createdAt: 1 }, returnDocument: "after" },
    )) as unknown as AgentEventDoc | null
    if (!event) break
    claimed.push(event)
  }
  return claimed
}

export function eventPromptBlock(event: AgentEventDoc | null | undefined): string {
  if (!event) return ""
  const detail = Object.entries(event.payload)
    .slice(0, 6)
    .map(([key, value]) => `${key}: ${String(value).slice(0, 160)}`)
    .join("; ")
  return `EVENT TRIGGERED THIS RUN (background data): ${event.type}${detail ? ` — ${detail}` : ""}`
}
