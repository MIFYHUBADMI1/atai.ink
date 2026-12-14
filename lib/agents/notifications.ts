import "server-only"

import { usersCol } from "@/lib/db/collections"
import { sendMail } from "@/lib/email/mailer"
import { agentProblemEmail, agentReportEmail } from "@/lib/email/templates"
import { getAppUrl } from "@/lib/env"
import { logger } from "@/lib/logging/logger"
import { describeRunTrigger } from "@/lib/agents/labels"
import type { AgentReport, AgentRunDoc, AutonomousAgentDoc } from "@/lib/types/autonomous-agents"

export type AgentReportNotificationResult = "sent" | "skipped" | "failed"

interface Recipient {
  email: string
  name: string
}

async function loadRecipient(userId: string): Promise<Recipient | null> {
  const user = await (await usersCol()).findOne(
    { id: userId, deletedAt: { $exists: false }, banned: { $ne: true }, suspended: { $ne: true } },
    { projection: { email: 1, name: 1 } },
  )
  const email = typeof user?.email === "string" ? user.email : ""
  if (!email) return null
  const name = typeof user?.name === "string" && user.name.trim() ? user.name.trim().split(" ")[0] : "there"
  return { email, name }
}

function shouldEmail(run: AgentRunDoc, agent: AutonomousAgentDoc): boolean {
  // A manual run is watched by the founder in the UI; background work is not.
  if (run.source === "manual") return false
  return agent.notifyByEmail !== false
}

/**
 * Email the owner when a background report lands. A manual run is watched by
 * the founder, so it is skipped; the per-agent switch is the opt-out. A failed
 * send is logged and never fails the run that produced the report.
 */
export async function sendAgentReportEmail(input: {
  run: AgentRunDoc
  agent: AutonomousAgentDoc
  projectName: string
  report: AgentReport
  send?: typeof sendMail
}): Promise<AgentReportNotificationResult> {
  if (!shouldEmail(input.run, input.agent)) return "skipped"
  const recipient = await loadRecipient(input.run.userId)
  if (!recipient) return "skipped"

  try {
    await (input.send ?? sendMail)({
      to: recipient.email,
      ...agentReportEmail(recipient.name, input.agent.name, input.projectName, {
        summary: input.report.summary,
        findings: input.report.findings.map((finding) => ({ title: finding.title, severity: finding.severity })),
        actions: input.report.actions.map((action) => ({ title: action.title })),
        reportUrl: `${getAppUrl()}/agents/${input.agent.id}?run=${input.run.id}`,
        trigger: describeRunTrigger(input.run.source, input.run.trigger),
      }),
    })
    return "sent"
  } catch (error) {
    logger.warn("agents", "report email failed", {
      userId: input.run.userId,
      agentId: input.agent.id,
      runId: input.run.id,
      message: error instanceof Error ? error.message : String(error),
    })
    return "failed"
  }
}

/**
 * Email the owner when a background run finally fails or an agent pauses
 * itself. The message names the trigger, the reason, whether the charge was
 * refunded, and where to act, so the founder is not left with a silent stall.
 */
export async function sendAgentProblemEmail(input: {
  agent: AutonomousAgentDoc
  projectName: string
  kind: "failed" | "paused"
  reason: string
  trigger: string
  refunded?: boolean
  run?: AgentRunDoc
  send?: typeof sendMail
}): Promise<AgentReportNotificationResult> {
  if (input.agent.notifyByEmail === false) return "skipped"
  // A manual failure is already on the screen the founder started it from.
  if (input.run?.source === "manual") return "skipped"
  const recipient = await loadRecipient(input.agent.userId)
  if (!recipient) return "skipped"

  const appUrl = getAppUrl()
  const isCredits = /credit/i.test(input.reason)
  const actionUrl =
    input.kind === "paused" && isCredits
      ? `${appUrl}/settings/billing`
      : `${appUrl}/agents/${input.agent.id}`
  const actionLabel = input.kind === "paused" && isCredits ? "Top up credits" : "Open the agent"
  const nextStep =
    input.kind === "failed"
      ? input.refunded
        ? "The run charge was refunded. Open the agent to see the error and run it again when you are ready."
        : "Open the agent to see the error and run it again when you are ready."
      : isCredits
        ? "Top up your credits, then set the agent back to Active. It will resume on its schedule."
        : "Check your plan or the agent's settings, then set it back to Active."

  try {
    await (input.send ?? sendMail)({
      to: recipient.email,
      ...agentProblemEmail(recipient.name, input.agent.name, input.projectName, {
        kind: input.kind,
        reason: input.reason,
        trigger: input.trigger,
        refunded: input.refunded,
        nextStep,
        actionUrl,
        actionLabel,
      }),
    })
    return "sent"
  } catch (error) {
    logger.warn("agents", "problem email failed", {
      userId: input.agent.userId,
      agentId: input.agent.id,
      kind: input.kind,
      message: error instanceof Error ? error.message : String(error),
    })
    return "failed"
  }
}
