import "server-only"

import { generateText, stepCountIs } from "ai"
import { agentRunsCol, usersCol } from "@/lib/db/collections"
import { aiSignal } from "@/lib/api/ai-context"
import { prepareAgentTurn } from "@/lib/cofounder/agent"
import { getTool } from "@/lib/cofounder/tool-registry"
import type { AgentReport, AgentRunDoc, AutonomousAgentDoc } from "@/lib/types/autonomous-agents"
import { buildAgentSystemSuffix, buildAgentTaskPrompt } from "./prompt"
import { parseAgentReport } from "./report"

/** One autonomous turn is bounded: four read steps and a four-minute ceiling. */
export const MAX_AGENT_STEPS = 4
export const AGENT_RUN_TIMEOUT_MS = 240_000

export interface AutonomousTurnResult {
  report: AgentReport
  engine: string
}

/**
 * Run one autonomous turn. The agent gets only the registry's READ tools, so
 * it cannot prepare, approve, build, deploy, publish or spend. A reply that is
 * not usable JSON is still stored verbatim; the founder sees what the model
 * said rather than an empty report.
 */
export async function runAutonomousAgentTurn(input: {
  run: AgentRunDoc
  agent: AutonomousAgentDoc
  projectName: string
  connectedBusiness: boolean
}): Promise<AutonomousTurnResult> {
  const user = await (await usersCol()).findOne({ id: input.run.userId })
  if (!user) throw new Error("The agent owner no longer exists.")

  // The agent reads its own last completed report, so `watch` and `brief` can
  // say what changed instead of describing the business from scratch each time.
  const previous = (await (await agentRunsCol()).findOne(
    { agentId: input.agent.id, status: "completed", report: { $exists: true } },
    { sort: { createdAt: -1 }, projection: { report: 1 } },
  )) as unknown as { report?: AgentReport } | null
  const previousReport = previous?.report
    ? {
        generatedAt: previous.report.generatedAt,
        summary: previous.report.summary,
        findings: previous.report.findings.map((finding) => ({
          title: finding.title,
          severity: finding.severity,
        })),
        actions: previous.report.actions.map((action) => ({ title: action.title })),
      }
    : null

  const prepared = await prepareAgentTurn({
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      emailVerified: user.emailVerified,
    },
    message: buildAgentTaskPrompt({
      kind: input.agent.kind,
      objective: input.agent.objective,
      projectName: input.projectName,
      connectedBusiness: input.connectedBusiness,
      previousReport,
    }),
    conversationId: `agent_${input.agent.id}_${input.run.id}`,
    activeProjectId: input.run.projectId,
    ...(input.run.businessId ? { activeBusinessId: input.run.businessId } : {}),
    currentRoute: "/agents",
    ...(input.connectedBusiness ? { currentSurface: "business" } : {}),
  })

  // The agent surface is read-only by construction, not by instruction. Remove
  // every non-READ tool and the confirmation bridge before the model sees them.
  for (const name of Object.keys(prepared.tools)) {
    if (name === "prepare_request") {
      delete prepared.tools[name]
      continue
    }
    const definition = getTool(name)
    if (!definition || definition.risk !== "READ") delete prepared.tools[name]
  }

  const result = await generateText({
    model: prepared.resolved.model,
    system: `${prepared.system}${buildAgentSystemSuffix()}`,
    prompt: prepared.prompt,
    tools: prepared.tools,
    stopWhen: stepCountIs(MAX_AGENT_STEPS),
    maxOutputTokens: 6_000,
    maxRetries: 1,
    abortSignal: aiSignal(AbortSignal.timeout(AGENT_RUN_TIMEOUT_MS)),
  })

  const text = result.text?.trim() ?? ""
  if (!text) throw new Error("The agent returned an empty reply.")

  const report = parseAgentReport(text)
  report.engine = prepared.resolved.modelId
  return { report, engine: prepared.resolved.modelId }
}
