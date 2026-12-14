import "server-only"

import {
  agentActivityCol,
  agentEventsCol,
  agentFindingsCol,
  agentMemoryCol,
  agentMetricSnapshotsCol,
  agentReportSharesCol,
  agentRunsCol,
  agentTasksCol,
  autonomousAgentsCol,
} from "@/lib/db/collections"
import type { AgentRunDoc } from "@/lib/types/autonomous-agents"
import { logger } from "@/lib/logging/logger"
import { refundAgentRunCharge } from "./refunds"

/**
 * Agent cleanup, deliberately separate from `service.ts`.
 *
 * A project delete route needs to remove agent rows, but importing the agent
 * service would pull in the co-founder turn pipeline and its model tooling.
 * This module touches the agent collections plus the ledger refund helper.
 */

async function deleteSharesForRuns(runIds: string[]): Promise<void> {
  if (runIds.length === 0) return
  await (await agentReportSharesCol()).deleteMany({ runId: { $in: runIds } })
}

/** Delete every agent artifact for a business that is being removed. Billing
 * ledger rows are deliberately retained. */
export async function deleteAgentDataForBusiness(businessId: string): Promise<void> {
  const runsCol = await agentRunsCol()
  const queued = (await runsCol
    .find({ businessId, status: "queued", chargeKey: { $exists: true } })
    .toArray()) as unknown as AgentRunDoc[]
  for (const run of queued) await refundAgentRunCharge(run)
  const runIds = (await runsCol
    .find({ businessId }, { projection: { id: 1 } })
    .toArray()) as unknown as Array<{ id: string }>
  await Promise.all([
    (await autonomousAgentsCol()).deleteMany({ businessId }),
    (await agentRunsCol()).deleteMany({ businessId }),
    deleteSharesForRuns(runIds.map((run) => run.id)),
    (await agentFindingsCol()).deleteMany({ businessId }),
    (await agentMetricSnapshotsCol()).deleteMany({ businessId }),
    (await agentMemoryCol()).deleteMany({ businessId }),
    (await agentTasksCol()).deleteMany({ businessId }),
    (await agentActivityCol()).deleteMany({ businessId }),
    (await agentEventsCol()).deleteMany({ businessId }),
  ])
}

/** Project deletion cleanup. Agents for a deleted project cannot run, and their
 * rows must not outlive the business they describe. */
export async function deleteAgentDataForProject(projectId: string): Promise<void> {
  const runsCol = await agentRunsCol()
  const queued = (await runsCol
    .find({ projectId, status: "queued", chargeKey: { $exists: true } })
    .toArray()) as unknown as AgentRunDoc[]
  for (const run of queued) await refundAgentRunCharge(run)
  const runIds = (await runsCol
    .find({ projectId }, { projection: { id: 1 } })
    .toArray()) as unknown as Array<{ id: string }>
  const agentCount = await (await autonomousAgentsCol()).countDocuments({ projectId })
  await Promise.all([
    (await autonomousAgentsCol()).deleteMany({ projectId }),
    (await agentRunsCol()).deleteMany({ projectId }),
    deleteSharesForRuns(runIds.map((run) => run.id)),
    (await agentFindingsCol()).deleteMany({ projectId }),
    (await agentMetricSnapshotsCol()).deleteMany({ projectId }),
    (await agentMemoryCol()).deleteMany({ projectId }),
    (await agentTasksCol()).deleteMany({ projectId }),
    (await agentActivityCol()).deleteMany({ projectId }),
    (await agentEventsCol()).deleteMany({ projectId }),
  ])
  if (agentCount > 0) {
    logger.info("agents", "project agent data deleted", { projectId, agents: agentCount })
  }
}
