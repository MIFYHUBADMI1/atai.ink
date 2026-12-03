/**
 * The pure half of the plan workspace: labels, the focused prompt a starting
 * point sends, and where an approved action's work will be visible.
 *
 * Client-safe by construction — the plan chat is a Client Component and must
 * not pull a server-only module through a type import.
 */

export type PlanHorizon = "immediate" | "short_term" | "later"

export interface PlanPriority {
  title: string
  explanation: string
  whyItMatters: string
  expectedOutcome: string
  priority: PlanHorizon
  ataiSection: string
  /** Business-addressed target, or "" when Atai has no surface for it yet. */
  href: string
  executableNow: boolean
  needs?: string
}

export const HORIZON_LABEL: Record<PlanHorizon, string> = {
  immediate: "Now",
  short_term: "Soon",
  later: "Later",
}

/**
 * A starting point becomes a real planning request: the co-founder already has
 * the assessment, so the prompt only has to name the move and what success
 * looks like.
 */
export function planPromptFor(priority: PlanPriority): string {
  const why = priority.whyItMatters || priority.explanation
  return [
    `Help me plan this next step: "${priority.title}".`,
    why ? `Why it matters: ${why}` : "",
    priority.expectedOutcome ? `What I want to happen: ${priority.expectedOutcome}` : "",
    "Give me a short, ordered plan with the first three actions, and tell me which Atai screen to use for each.",
  ]
    .filter(Boolean)
    .join("\n")
}

export interface ActionDestination {
  href: string
  label: string
}

/**
 * After an approval, the founder needs somewhere to watch the work. Every
 * destination here is a real operate page; the plan thread is the fallback
 * because the result card is written into it.
 */
export function destinationForTool(toolName: string, businessId: string): ActionDestination {
  const root = `/business/${businessId}`
  switch (toolName) {
    case "run_business_seo_audit":
      return { href: `${root}/seo-conversion-audit`, label: "SEO & conversion" }
    case "generate_marketing_copy":
    case "refine_marketing_content":
      return { href: `${root}/growth/studio`, label: "the Studio" }
    default:
      return { href: `${root}/plan`, label: "this plan" }
  }
}
