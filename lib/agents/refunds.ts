import "server-only"

import { grantCredits } from "@/lib/billing/credit-service"
import { logger } from "@/lib/logging/logger"
import type { AgentRunDoc } from "@/lib/types/autonomous-agents"

/**
 * Return a charged run's credits. Shared by the failure path and by cleanup of
 * a deleted project/business, so a queued charge never disappears with the row
 * that carried it. Idempotency is the charge key's `_refund` suffix.
 */
export async function refundAgentCharge(input: {
  userId: string
  runId: string
  chargeKey: string
  amount: number
  kind: string
}): Promise<boolean> {
  if (input.amount <= 0) return false
  try {
    await grantCredits({
      userId: input.userId,
      creditType: "permanent",
      amount: input.amount,
      transactionType: "other_reversal",
      idempotencyKey: `${input.chargeKey}_refund`,
      referenceType: "agent_run",
      referenceId: input.runId,
      metadata: {
        reason: "Autonomous agent run did not complete — automatic refund",
        feature: "autonomous_agents",
        kind: input.kind,
      },
    })
    return true
  } catch (error) {
    logger.warn("agents", "refund failed", {
      userId: input.userId,
      runId: input.runId,
      message: error instanceof Error ? error.message : String(error),
    })
    return false
  }
}

export async function refundAgentRunCharge(
  run: Pick<AgentRunDoc, "userId" | "id" | "chargeKey" | "charge" | "kind">,
): Promise<boolean> {
  if (!run.chargeKey) return false
  return refundAgentCharge({
    userId: run.userId,
    runId: run.id,
    chargeKey: run.chargeKey,
    amount: (run.charge?.subscriptionConsumed ?? 0) + (run.charge?.permanentConsumed ?? 0),
    kind: run.kind,
  })
}
