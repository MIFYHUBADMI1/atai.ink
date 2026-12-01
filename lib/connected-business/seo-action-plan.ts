import type { SeoAnalysisIssue, SeoAnalysisReport } from "@/lib/types/db"

export interface SeoPlanStep {
  id: string
  title: string
  why: string
  action: string
  evidence?: string
  pages?: string[]
  source: "focus" | "next_step" | "issue"
}

const MAX_STEPS = 8

function clean(value: string): string {
  return value.replace(/\s+/g, " ").trim()
}

function keyFor(value: string): string {
  return clean(value).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()
}

function shortTitle(value: string, max = 96): string {
  const text = clean(value)
  return text.length <= max ? text : `${text.slice(0, max - 1)}…`
}

/**
 * The report's prose becomes an ordered plan. Focus areas are the work the AI
 * ranked first; next steps that repeat one are folded into it, so the founder
 * is not asked to do the same thing twice.
 */
export function buildSeoActionPlan(analysis: SeoAnalysisReport): SeoPlanStep[] {
  const steps: SeoPlanStep[] = []
  const seenActions = new Set<string>()
  const seenTitles = new Set<string>()
  const add = (step: SeoPlanStep) => {
    const actionKey = keyFor(step.action)
    const titleKey = keyFor(step.title)
    if (!actionKey || seenActions.has(actionKey) || seenTitles.has(titleKey) || steps.length >= MAX_STEPS) return
    seenActions.add(actionKey)
    seenTitles.add(titleKey)
    steps.push(step)
  }

  analysis.whereToWork.forEach((item, index) => {
    add({
      id: `focus-${index}`,
      title: shortTitle(item.area),
      why: item.why,
      action: item.action,
      source: "focus",
    })
  })

  analysis.nextSteps.forEach((step, index) => {
    add({
      id: `next-${index}`,
      title: shortTitle(step),
      why: "The AI report lists this as the next step.",
      action: step,
      source: "next_step",
    })
  })

  if (steps.length === 0) {
    analysis.issues.forEach((issue, index) => {
      add({
        id: `issue-${index}`,
        title: shortTitle(issue.title),
        why: issue.whyItMatters,
        action: issue.action,
        evidence: issue.evidence,
        ...(issue.pages?.length ? { pages: issue.pages } : {}),
        source: "issue",
      })
    })
  }

  return steps
}

function promptLines(lines: Array<string | undefined>): string {
  return lines.filter((line): line is string => Boolean(line && line.trim())).join("\n")
}

/** A copy-ready prompt a founder can hand to a coding agent for one issue. */
export function fixPromptForIssue(issue: SeoAnalysisIssue, analysis: SeoAnalysisReport): string {
  return promptLines([
    `Fix one SEO issue from the Atai audit "${analysis.headline}".`,
    "",
    `Issue: ${issue.title}`,
    `Severity: ${issue.severity}`,
    `Evidence: ${issue.evidence}`,
    `Why it matters: ${issue.whyItMatters}`,
    `What to do: ${issue.action}`,
    issue.pages?.length ? `Affected pages: ${issue.pages.join(", ")}` : undefined,
    "",
    "Constraints:",
    "- Make the smallest safe change; do not rewrite unrelated pages.",
    "- Do not claim rankings, traffic or conversion improvements.",
    "- Tell me which files changed and how to verify the fix.",
  ])
}

/** A copy-ready prompt for one step of the ordered plan. */
export function fixPromptForPlanStep(step: SeoPlanStep, analysis: SeoAnalysisReport): string {
  return promptLines([
    `Fix one step from the Atai SEO plan "${analysis.headline}".`,
    "",
    `Step: ${step.title}`,
    `Why it matters: ${step.why}`,
    step.evidence ? `Evidence: ${step.evidence}` : undefined,
    step.pages?.length ? `Affected pages: ${step.pages.join(", ")}` : undefined,
    `What to do: ${step.action}`,
    "",
    "Constraints:",
    "- Make the smallest safe change; do not rewrite unrelated pages.",
    "- Do not claim rankings, traffic or conversion improvements.",
    "- Tell me which files changed and how to verify the fix.",
  ])
}

/** Stable per-business key so a founder's progress survives a reload. */
export function seoPlanStorageKey(businessId: string, plan: SeoPlanStep[]): string {
  let hash = 2166136261
  for (const step of plan) {
    const text = `${step.id}:${step.title}`
    for (let index = 0; index < text.length; index += 1) {
      hash ^= text.charCodeAt(index)
      hash = Math.imul(hash, 16777619)
    }
  }
  return `atai.seo.plan.${businessId}.${(hash >>> 0).toString(36)}`
}
