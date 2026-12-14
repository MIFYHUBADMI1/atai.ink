import type { AgentFindingEvidence } from "@/lib/types/autonomous-agents"

const MAX_PROMPT = 700

/**
 * The "Ask co-founder" continuation for a finding. The prompt is built from
 * the stored finding and evidence, so the co-founder starts from what the team
 * actually saw instead of a generic question.
 */
export function findingCofounderPrompt(finding: {
  title: string
  detail: string
  sourceAgentKind: string
  evidence?: AgentFindingEvidence[]
}): string {
  const evidence = finding.evidence?.[0]
  const evidenceLine = evidence
    ? ` Evidence: ${evidence.label}${evidence.value ? `: ${evidence.value}` : ""}${evidence.url ? ` (${evidence.url})` : ""}.`
    : ""
  return `Help me act on this finding from my ${finding.sourceAgentKind} agent: "${finding.title}". ${finding.detail}${evidenceLine} What should I do first, and how will we know it worked?`.slice(
    0,
    MAX_PROMPT,
  )
}

/** A deep link that opens the co-founder in the right scope with the finding. */
export function findingCofounderHref(
  finding: {
    projectId: string
    businessId?: string | null
    title: string
    detail: string
    sourceAgentKind: string
    evidence?: AgentFindingEvidence[]
  },
  options: { businessId?: string | null } = {},
): string {
  const businessId = options.businessId ?? finding.businessId ?? null
  const scope = businessId ? "business" : "project"
  const scopeId = businessId ?? finding.projectId
  return `/cofounder?scope=${scope}&scopeId=${encodeURIComponent(scopeId)}&prompt=${encodeURIComponent(
    findingCofounderPrompt(finding),
  )}`
}
