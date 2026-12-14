import "server-only"

import { agentRunsCol } from "@/lib/db/collections"
import type { AutonomousAgentDoc } from "@/lib/types/autonomous-agents"

const DAY_MS = 24 * 60 * 60 * 1000

/** Platform defaults. A founder can narrow them per agent; nobody can widen
 * them from the client. */
export const DEFAULT_MAX_RUNS_PER_DAY = 24
export const DEFAULT_MAX_CREDITS_PER_DAY = 6_000
export const DEFAULT_MAX_RUNS_PER_USER_PER_DAY = 60

export class AgentBudgetError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "AgentBudgetError"
  }
}

export interface AgentBudgetStatus {
  runsToday: number
  maxRuns: number
  creditsToday: number
  maxCredits: number
}

interface BillableRun {
  status?: string
  creditsCharged?: number
  charge?: { subscriptionConsumed: number; permanentConsumed: number }
}

function chargeOf(run: BillableRun): number {
  if (typeof run.creditsCharged === "number") return run.creditsCharged
  return (run.charge?.subscriptionConsumed ?? 0) + (run.charge?.permanentConsumed ?? 0)
}

/** A failed or cancelled run was refunded, so it must not count against the
 * daily credit budget. It still counts as an attempt for the run limit. */
export function billableCredits(runs: BillableRun[]): number {
  return runs
    .filter((run) => run.status !== "failed" && run.status !== "cancelled")
    .reduce((sum, run) => sum + chargeOf(run), 0)
}

export async function agentBudgetStatus(agent: AutonomousAgentDoc): Promise<AgentBudgetStatus> {
  const since = Date.now() - DAY_MS
  const runs = (await (await agentRunsCol())
    .find({ agentId: agent.id, createdAt: { $gte: since } })
    .project({ status: 1, creditsCharged: 1, charge: 1 })
    .toArray()) as unknown as BillableRun[]
  return {
    runsToday: runs.length,
    maxRuns: agent.budget?.maxRunsPerDay ?? DEFAULT_MAX_RUNS_PER_DAY,
    creditsToday: billableCredits(runs),
    maxCredits: agent.budget?.maxCreditsPerDay ?? DEFAULT_MAX_CREDITS_PER_DAY,
  }
}

/** Refuse a run that would exceed the agent's or the account's daily guard. */
export async function assertWithinBudget(agent: AutonomousAgentDoc, cost: number): Promise<void> {
  const status = await agentBudgetStatus(agent)
  if (status.runsToday >= status.maxRuns) {
    throw new AgentBudgetError(
      `This agent has already run ${status.runsToday} times in the last 24 hours (limit ${status.maxRuns}).`,
    )
  }
  if (status.creditsToday + cost > status.maxCredits) {
    throw new AgentBudgetError(
      `This agent has spent ${status.creditsToday.toLocaleString()} credits in the last 24 hours; another run would pass its ${status.maxCredits.toLocaleString()} credit limit.`,
    )
  }
  const userRuns = await (await agentRunsCol()).countDocuments({
    userId: agent.userId,
    createdAt: { $gte: Date.now() - DAY_MS },
  })
  if (userRuns >= DEFAULT_MAX_RUNS_PER_USER_PER_DAY) {
    throw new AgentBudgetError(
      `Your agents have run ${userRuns} times in the last 24 hours (account limit ${DEFAULT_MAX_RUNS_PER_USER_PER_DAY}).`,
    )
  }
}
