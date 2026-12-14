import "server-only"

import { logger } from "@/lib/logging/logger"
import { keepAlive } from "@/lib/server/keep-alive"
import type { AgentEventType } from "@/lib/types/autonomous-agents"

/**
 * Event producers for the autonomous agent team.
 *
 * A product event (a deployment, a finished audit, a completed task) is written
 * to `agent_events` and the sweep is woken in the background. The imports are
 * dynamic on purpose: a deploy route or an audit service must not pull the
 * whole co-founder pipeline into its module graph just to enqueue one row, and
 * a failed enqueue must never fail the product action that caused it.
 */
export async function notifyAgentEvent(input: {
  userId: string
  projectId: string
  businessId?: string
  type: AgentEventType
  dedupeKey?: string
  payload?: Record<string, unknown>
}): Promise<void> {
  try {
    const { enqueueAgentEvent } = await import("./events")
    const eventId = await enqueueAgentEvent(input)
    if (!eventId) return
    keepAlive(
      import("./service")
        .then(({ runAgentSweep }) => runAgentSweep({ limit: 2 }))
        .catch((error) => {
          logger.warn("agents", "event sweep failed", {
            projectId: input.projectId,
            type: input.type,
            message: error instanceof Error ? error.message : String(error),
          })
        }),
    )
  } catch (error) {
    logger.warn("agents", "event enqueue failed", {
      projectId: input.projectId,
      type: input.type,
      message: error instanceof Error ? error.message : String(error),
    })
  }
}
