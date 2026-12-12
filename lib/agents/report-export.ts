import type { AgentReport, AutonomousAgentKind } from "@/lib/types/autonomous-agents"
import { AGENT_KIND_LABELS } from "./labels"

export interface AgentReportExportInput {
  agentName: string
  kind: AutonomousAgentKind
  projectName: string
  report: AgentReport
}

const MAX_TEXT_CHARS = 20_000

function clean(value: string, max = MAX_TEXT_CHARS): string {
  return value.replace(/\r\n/g, "\n").trim().slice(0, max)
}

/** A portable Markdown copy of one report. Pure, so the browser can download it. */
export function agentReportMarkdown(input: AgentReportExportInput): string {
  const { report } = input
  const lines: string[] = [
    `# ${input.agentName} report`,
    "",
    `**Business:** ${input.projectName}`,
    `**Agent:** ${AGENT_KIND_LABELS[input.kind]}`,
    `**Generated:** ${new Date(report.generatedAt).toISOString()}`,
  ]
  if (report.engine) lines.push(`**Engine:** ${report.engine}`)
  if (!report.parsed) {
    lines.push("**Note:** the engine replied outside the report format; the text below is verbatim.")
  }
  lines.push("", "## Summary", "", clean(report.summary))

  if (report.findings.length > 0) {
    lines.push("", "## Findings", "")
    report.findings.forEach((finding, index) => {
      lines.push(`### ${index + 1}. ${clean(finding.title, 300)} (${finding.severity})`, "")
      lines.push(clean(finding.detail))
      if (finding.evidence) {
        lines.push("", `> Evidence: ${clean(finding.evidence, 2_000).replace(/\n/g, " ")}`)
      }
      lines.push("")
    })
  }

  if (report.actions.length > 0) {
    lines.push("", "## Next steps", "")
    report.actions.forEach((action, index) => {
      lines.push(`${index + 1}. **${clean(action.title, 300)}** (${action.kind}) — ${clean(action.detail)}`)
    })
  }

  lines.push("", "---", "", "Shared from Atai.")
  return `${lines.join("\n").replace(/\n{3,}/g, "\n\n").trimEnd()}\n`
}

export function agentReportFileName(input: { agentName: string; generatedAt: number }): string {
  const slug =
    input.agentName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "agent"
  const date = new Date(input.generatedAt).toISOString().slice(0, 10)
  return `${slug}-report-${date}.md`
}
