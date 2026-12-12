import type { AgentReport, AgentReportAction, AgentReportFinding } from "@/lib/types/autonomous-agents"

export interface AgentRunComparison {
  beforeId: string | null
  afterId: string
  newFindings: AgentReportFinding[]
  resolvedFindings: AgentReportFinding[]
  persistingFindings: AgentReportFinding[]
  changedFindings: { before: AgentReportFinding; after: AgentReportFinding }[]
  newActions: AgentReportAction[]
  removedActions: AgentReportAction[]
  persistingActions: AgentReportAction[]
}

function key(title: string): string {
  return title.trim().toLowerCase().replace(/\s+/g, " ")
}

function sameText(a: string, b: string): boolean {
  return a.trim().replace(/\s+/g, " ") === b.trim().replace(/\s+/g, " ")
}

/**
 * Compare two reports from the same agent. A finding is the same finding when
 * its title matches; it changed when its severity or detail did. Actions are
 * matched the same way, without a detail comparison.
 */
export function compareAgentRuns(
  before: { id: string; report: AgentReport } | null,
  after: { id: string; report: AgentReport },
): AgentRunComparison {
  const beforeFindings = new Map((before?.report.findings ?? []).map((finding) => [key(finding.title), finding]))
  const afterFindings = new Map(after.report.findings.map((finding) => [key(finding.title), finding]))
  const newFindings: AgentReportFinding[] = []
  const resolvedFindings: AgentReportFinding[] = []
  const persistingFindings: AgentReportFinding[] = []
  const changedFindings: { before: AgentReportFinding; after: AgentReportFinding }[] = []

  for (const [findingKey, finding] of afterFindings) {
    const previous = beforeFindings.get(findingKey)
    if (!previous) {
      newFindings.push(finding)
    } else if (previous.severity !== finding.severity || !sameText(previous.detail, finding.detail)) {
      changedFindings.push({ before: previous, after: finding })
    } else {
      persistingFindings.push(finding)
    }
  }
  for (const [findingKey, finding] of beforeFindings) {
    if (!afterFindings.has(findingKey)) resolvedFindings.push(finding)
  }

  const beforeActions = new Map((before?.report.actions ?? []).map((action) => [key(action.title), action]))
  const afterActions = new Map(after.report.actions.map((action) => [key(action.title), action]))

  return {
    beforeId: before?.id ?? null,
    afterId: after.id,
    newFindings,
    resolvedFindings,
    persistingFindings,
    changedFindings,
    newActions: [...afterActions].filter(([actionKey]) => !beforeActions.has(actionKey)).map(([, action]) => action),
    removedActions: [...beforeActions].filter(([actionKey]) => !afterActions.has(actionKey)).map(([, action]) => action),
    persistingActions: [...afterActions].filter(([actionKey]) => beforeActions.has(actionKey)).map(([, action]) => action),
  }
}
