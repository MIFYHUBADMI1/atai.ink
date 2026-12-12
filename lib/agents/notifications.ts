import "server-only"

import { usersCol } from "@/lib/db/collections"
import { sendMail } from "@/lib/email/mailer"
import { agentReportEmail } from "@/lib/email/templates"
import { getAppUrl } from "@/lib/env"
import { logger } from "@/lib/logging/logger"
import type { AgentReport, AgentRunDoc, AutonomousAgentDoc } from "@/lib/types/autonomous-agents"

export type AgentReportNotificationResult = "sent" | "skipped" | "failed"

/**
 * Email the owner when a scheduled report lands. A manual run is watched by the
 * founder, so it is skipped; the per-agent switch is the opt-out. A failed send
 * is logged and never fails the run that produced the report.
 */
export async function sendScheduledAgentReportEmail(input: {
  run: AgentRunDoc
  agent: AutonomousAgentDoc
  projectName: string
  report: AgentReport
  send?: typeof sendMail
}): Promise<AgentReportNotificationResult> {
  if (input.run.source !== "schedule") return "skipped"
  if (input.agent.notifyByEmail === false) return "skipped"

  const user = await (await usersCol()).findOne(
    { id: input.run.userId, deletedAt: { $exists: false }, banned: { $ne: true }, suspended: { $ne: true } },
    { projection: { email: 1, name: 1 } },
  )
  const email = typeof user?.email === "string" ? user.email : ""
  if (!email) return "skipped"
  const name =
    typeof user?.name === "string" && user.name.trim() ? user.name.trim().split(" ")[0] : "there"

  try {
    await (input.send ?? sendMail)({
      to: email,
      ...agentReportEmail(name, input.agent.name, input.projectName, {
        summary: input.report.summary,
        findings: input.report.findings.map((finding) => ({ title: finding.title, severity: finding.severity })),
        actions: input.report.actions.map((action) => ({ title: action.title })),
        reportUrl: `${getAppUrl()}/agents/${input.agent.id}?run=${input.run.id}`,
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
