import "server-only"

import { generateText, stepCountIs } from "ai"
import { agentEventsCol, agentRunsCol, usersCol } from "@/lib/db/collections"
import { aiSignal } from "@/lib/api/ai-context"
import { prepareAgentTurn } from "@/lib/cofounder/agent"
import { getTool } from "@/lib/cofounder/tool-registry"
import type { MirrorProject } from "@/lib/types/project"
import type {
  AgentEventDoc,
  AgentExecutionTrace,
  AgentMetricSnapshotDoc,
  AgentReport,
  AgentRunDoc,
  AgentTraceStep,
  AutonomousAgentDoc,
} from "@/lib/types/autonomous-agents"
import { buildAgentIntelligence } from "./intelligence"
import type { MeasuredFinding } from "./findings"
import { allowedToolNames } from "./registry"
import { captureSnapshot } from "./snapshots"
import { eventPromptBlock } from "./events"
import { buildAgentSystemSuffix, buildAgentTaskPrompt } from "./prompt"
import { parseAgentReport } from "./report"

/** One autonomous turn is bounded: four read steps and a four-minute ceiling. */
export const MAX_AGENT_STEPS = 4
export const AGENT_RUN_TIMEOUT_MS = 240_000

export interface AutonomousTurnResult {
  report: AgentReport
  engine: string
  trace: AgentExecutionTrace
  snapshot: AgentMetricSnapshotDoc | null
  measuredFindings: MeasuredFinding[]
}

interface TraceShape {
  steps?: Array<{
    toolCalls?: Array<{ toolName?: string }>
    toolResults?: Array<{ toolName?: string }>
  }>
  usage?: { inputTokens?: number; outputTokens?: number; totalTokens?: number }
}

function traceSteps(
  result: unknown,
  startedAt: number,
): { steps: AgentTraceStep[]; usage?: AgentExecutionTrace["usage"] } {
  const shape = result as TraceShape
  const steps: AgentTraceStep[] = []
  let offset = 0
  for (const step of shape.steps ?? []) {
    const results = new Set((step.toolResults ?? []).map((item) => item.toolName).filter(Boolean))
    for (const call of step.toolCalls ?? []) {
      if (!call.toolName) continue
      steps.push({ name: call.toolName, at: startedAt + offset, ok: results.has(call.toolName) })
      offset += 1
    }
  }
  const usage = shape.usage
  return {
    steps: steps.slice(0, 20),
    ...(usage
      ? {
          usage: {
            ...(typeof usage.inputTokens === "number" ? { inputTokens: usage.inputTokens } : {}),
            ...(typeof usage.outputTokens === "number" ? { outputTokens: usage.outputTokens } : {}),
            ...(typeof usage.totalTokens === "number" ? { totalTokens: usage.totalTokens } : {}),
          },
        }
      : {}),
  }
}

/**
 * Run one autonomous turn. The role allowlist and the READ-only filter are both
 * applied before the model sees a tool, so an agent cannot prepare, approve,
 * build, deploy, publish or spend. A reply that is not usable JSON is still
 * stored verbatim; the founder sees what the model said rather than an empty
 * report.
 */
export async function runAutonomousAgentTurn(input: {
  run: AgentRunDoc
  agent: AutonomousAgentDoc
  project: MirrorProject
}): Promise<AutonomousTurnResult> {
  const startedAt = Date.now()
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

  const connectedBusiness =
    Boolean(input.project.businessId) || input.project.startingPoint === "existing_business"
  const snapshot = await captureSnapshot({
    userId: input.run.userId,
    project: input.project,
    runId: input.run.id,
    agentId: input.agent.id,
    ...(input.run.businessId ? { businessId: input.run.businessId } : {}),
    now: startedAt,
  }).catch(() => null)
  const intelligence = await buildAgentIntelligence({
    userId: input.run.userId,
    project: input.project,
    agent: input.agent,
    currentSnapshot: snapshot,
  })
  const event = input.run.eventId
    ? ((await (await agentEventsCol()).findOne({ id: input.run.eventId })) as unknown as AgentEventDoc | null)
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
      projectName: input.project.name?.trim() || "this business",
      connectedBusiness,
      previousReport,
      intelligenceBlock: intelligence.promptBlock,
      eventBlock: eventPromptBlock(event),
    }),
    conversationId: `agent_${input.agent.id}_${input.run.id}`,
    activeProjectId: input.run.projectId,
    ...(input.run.businessId ? { activeBusinessId: input.run.businessId } : {}),
    currentRoute: "/agents",
    ...(connectedBusiness ? { currentSurface: "business" } : {}),
  })

  // The role allowlist narrows the surface READ set. Neither list can grant a
  // write: the risk filter below removes every non-READ tool regardless.
  const allowed = allowedToolNames(input.agent.kind)
  for (const name of Object.keys(prepared.tools)) {
    if (name === "prepare_request") {
      delete prepared.tools[name]
      continue
    }
    const definition = getTool(name)
    if (!definition || definition.risk !== "READ" || !allowed.has(name)) delete prepared.tools[name]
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
  const traceShape = traceSteps(result, startedAt)
  const trace: AgentExecutionTrace = {
    engine: prepared.resolved.modelId,
    startedAt,
    completedAt: Date.now(),
    steps: traceShape.steps,
    toolCalls: traceShape.steps.length,
    ...(traceShape.usage ? { usage: traceShape.usage } : {}),
    creditsCharged: input.run.creditsCharged ?? 0,
  }
  return {
    report,
    engine: prepared.resolved.modelId,
    trace,
    snapshot,
    measuredFindings: intelligence.measuredFindings,
  }
}
